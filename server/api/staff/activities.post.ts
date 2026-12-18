import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { checkedInOn, assertCheckedInOn } from '~~/server/services/attendance'
import { attachPhotos, notifyActivityParents, splitPhotoParts } from '~~/server/services/activityPhotos'
import { assertPhotosEnabled } from '~~/server/utils/settings'
import { assertMyClassroom, assertChildrenInMyRooms } from '~~/server/utils/scope'
import { today } from '~~/server/utils/time'
import { planForStaff } from '~~/server/services/activityPlan'

/**
 * One entry updates every participating child's parents — and only children who checked
 * in on the activity's day can take part. Sent as multipart when photos come with it, so
 * the activity, its photos and the one notification per parent all happen in one go.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const multipart = (getHeader(event, 'content-type') || '').includes('multipart/form-data')
  const parts = multipart ? (await readMultipartFormData(event)) || [] : []
  const b = multipart
    ? JSON.parse(parts.find((p) => p.name === 'payload')?.data.toString() || '{}')
    : await readBody(event)
  const { group, closeups } = splitPhotoParts(parts)
  if (group.length || closeups.size) await assertPhotosEnabled()
  if (!b.title?.trim()) throw createError({ statusCode: 400, message: 'Give the activity a title.' })
  const scope = b.scope === 'INDIVIDUAL' ? 'INDIVIDUAL' : b.scope === 'MULTI' ? 'MULTI' : 'CLASS'
  if ((scope === 'CLASS' || scope === 'MULTI') && !b.classroomId) throw createError({ statusCode: 400, message: 'Choose a classroom.' })
  if (scope === 'INDIVIDUAL' && !b.childId) throw createError({ statusCode: 400, message: 'Choose a child.' })
  if (scope === 'MULTI' && (!Array.isArray(b.participantIds) || !b.participantIds.length))
    throw createError({ statusCode: 400, message: 'Choose at least one child.' })

  // A date-only value: the day as typed, or today in Malaysia (not the server's UTC day).
  const day = b.date ? new Date(String(b.date).slice(0, 10)) : today()
  if (Number.isNaN(day.getTime())) throw createError({ statusCode: 400, message: 'That date could not be read.' })
  // A teacher records activities for their own classrooms and children.
  if (scope === 'CLASS' || scope === 'MULTI') await assertMyClassroom(actor, Number(b.classroomId))

  let participantIds: number[] = []
  if (scope === 'CLASS') {
    const roll = (await prisma.child.findMany({
      where: { classroom_id: Number(b.classroomId), deleted_at: null, status: 'ACTIVE' },
    })).map((c) => c.id)
    const present = await checkedInOn(roll, day)
    if (!present.length) throw createError({ statusCode: 400, message: 'No children in this class checked in on that day.' })
    // A teacher may untick someone; they can never add a child who was not in.
    participantIds = Array.isArray(b.participantIds) && b.participantIds.length
      ? b.participantIds.map(Number)
      : present
    await assertCheckedInOn(participantIds, day)
  } else if (scope === 'MULTI') {
    participantIds = b.participantIds.map(Number)
    await assertCheckedInOn(participantIds, day)
  } else {
    participantIds = [Number(b.childId)]
    await assertCheckedInOn(participantIds, day)
  }

  await assertChildrenInMyRooms(actor, participantIds)

  // The branch comes from what the activity is about — its classroom, or its one child —
  // never from who is signed in: a super admin, or a teacher at two branches, covers more
  // than one, and the activity must still belong to exactly one.
  const anchor = scope === 'INDIVIDUAL'
    ? await prisma.child.findUnique({ where: { id: Number(b.childId) }, select: { centre_id: true } })
    : await prisma.classroom.findUnique({ where: { id: Number(b.classroomId) }, select: { centre_id: true } })
  if (!anchor)
    throw createError({ statusCode: 404, message: scope === 'INDIVIDUAL' ? 'That child was not found.' : 'That classroom was not found.' })
  const centreId = anchor.centre_id
  if (await prisma.child.count({ where: { id: { in: participantIds }, centre_id: { not: centreId } } }))
    throw createError({ statusCode: 400, message: 'Every child in an activity must be at the same branch as its classroom.' })

  // Recorded from an RPA written ahead: it must still be waiting, and at the same branch.
  const planId = b.planId ? Number(b.planId) : null
  if (planId) {
    const { plan } = await planForStaff(actor, planId)
    if (plan.activity_id)
      throw createError({ statusCode: 400, message: 'That RPA is already attached to another activity.' })
    if (plan.centre_id !== centreId)
      throw createError({ statusCode: 400, message: 'That RPA was written for another branch.' })
  }

  const activity = await prisma.activity.create({
    data: {
      centre_id: centreId,
      scope: scope === 'MULTI' ? 'CLASS' : scope,
      classroom_id: (scope === 'CLASS' || scope === 'MULTI') ? Number(b.classroomId) : null,
      child_id: scope === 'INDIVIDUAL' ? Number(b.childId) : null,
      date: day, title: b.title.trim(), description: b.description || null,
      start_time: b.startTime || null, end_time: b.endTime || null, created_by: actor.id,
      domains: b.domainIds?.length ? { create: b.domainIds.map((id: number) => ({ domain_id: Number(id) })) } : undefined,
      participants: { create: participantIds.map((id) => ({ child_id: id, note: b.notes?.[id] || null })) },
    },
    include: { classroom: true, child: true, participants: { include: { child: true } } },
  })

  // Photos are checked before they are stored; a refused one takes the activity with it,
  // so the teacher can fix the form and save again without a duplicate entry.
  let photos = null
  if (group.length || closeups.size) {
    try {
      photos = await attachPhotos(activity, group, closeups, actor.id)
    } catch (e) {
      await prisma.activity.delete({ where: { id: activity.id } })
      throw e
    }
  }
  // The RPA now belongs to this activity; its day, title and class follow the activity's.
  // Only one waiting RPA is taken, so two saves at once cannot both claim it.
  let planLinked = false
  if (planId) {
    planLinked = (await prisma.activityPlan.updateMany({
      where: { id: planId, activity_id: null },
      data: { activity_id: activity.id, classroom_id: activity.classroom_id, date: activity.date, title: activity.title },
    })).count === 1
  }
  // Only the parents of children who took part — never the whole class.
  const notified = await notifyActivityParents(activity, photos, true)
  await record(event, {
    action: 'ACTIVITY_CREATED', entity: 'Activity', entityId: activity.id, entityLabel: activity.title,
    after: { scope, plan: planLinked ? planId : undefined, participants: participantIds.length, photos: photos?.uploaded ?? 0, closeups: photos ? [...photos.closeups.values()].reduce((a, n) => a + n, 0) : 0 },
  })
  return {
    ok: true, id: activity.id, participants: participantIds.length, notified, planLinked,
    uploaded: photos?.uploaded ?? 0, tagged: photos?.tagged ?? 0, withheld: photos?.withheld ?? [],
    closeups: photos ? [...photos.closeups.values()].reduce((a, n) => a + n, 0) : 0,
  }
})
