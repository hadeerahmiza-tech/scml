import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, parentsForChild, parentsForClassroom } from '~~/server/services/notify'

/** One entry updates every participating child's parents. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const b = await readBody(event)
  if (!b.title?.trim()) throw createError({ statusCode: 400, message: 'Give the activity a title.' })
  const scope = b.scope === 'INDIVIDUAL' ? 'INDIVIDUAL' : b.scope === 'MULTI' ? 'MULTI' : 'CLASS'
  if ((scope === 'CLASS' || scope === 'MULTI') && !b.classroomId) throw createError({ statusCode: 400, message: 'Choose a classroom.' })
  if (scope === 'INDIVIDUAL' && !b.childId) throw createError({ statusCode: 400, message: 'Choose a child.' })
  if (scope === 'MULTI' && (!Array.isArray(b.participantIds) || !b.participantIds.length))
    throw createError({ statusCode: 400, message: 'Choose at least one child.' })

  const date = b.date ? new Date(b.date) : new Date()
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))

  let participantIds: number[] = []
  if (scope === 'CLASS') {
    participantIds = Array.isArray(b.participantIds) && b.participantIds.length
      ? b.participantIds.map(Number)
      : (await prisma.child.findMany({
          where: { classroom_id: Number(b.classroomId), deleted_at: null, status: 'ACTIVE' },
        })).map((c) => c.id)
  } else if (scope === 'MULTI') {
    participantIds = b.participantIds.map(Number)
  } else {
    participantIds = [Number(b.childId)]
  }

  const activity = await prisma.activity.create({
    data: {
      scope: scope === 'MULTI' ? 'CLASS' : scope,
      classroom_id: (scope === 'CLASS' || scope === 'MULTI') ? Number(b.classroomId) : null,
      child_id: scope === 'INDIVIDUAL' ? Number(b.childId) : null,
      date: day, title: b.title.trim(), description: b.description || null,
      start_time: b.startTime || null, end_time: b.endTime || null, created_by: actor.id,
      domains: b.domainIds?.length ? { create: b.domainIds.map((id: number) => ({ domain_id: Number(id) })) } : undefined,
      participants: { create: participantIds.map((id) => ({ child_id: id, note: b.notes?.[id] || null })) },
    },
    include: { classroom: true, child: true },
  })

  let parents: number[]
  if (scope === 'INDIVIDUAL') {
    parents = await parentsForChild(Number(b.childId))
  } else if (scope === 'MULTI') {
    const sets = await Promise.all(participantIds.map(id => parentsForChild(id)))
    parents = [...new Set(sets.flat())]
  } else {
    parents = await parentsForClassroom(Number(b.classroomId))
  }
  await notify(parents, {
    title: `New activity: ${activity.title}`,
    body: scope === 'INDIVIDUAL' ? `For ${activity.child?.full_name}`
                                : `${activity.classroom?.name} · ${participantIds.length} children took part`,
    link: '/parent', kind: 'ACTIVITY', entity: 'Activity', entityId: activity.id,
  })
  await record(event, {
    action: 'ACTIVITY_CREATED', entity: 'Activity', entityId: activity.id, entityLabel: activity.title,
    after: { scope, participants: participantIds.length },
  })
  return { ok: true, id: activity.id, participants: participantIds.length, notified: parents.length }
})
