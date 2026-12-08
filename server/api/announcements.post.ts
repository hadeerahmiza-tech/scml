import { requireStaff, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, adminsFor } from '~~/server/services/notify'
import { assertMyClassroom } from '~~/server/utils/scope'
import { resolveScope } from '~~/server/utils/centre'
import { resolveTargeting, audienceTargets, runDates, attachableImage } from '~~/server/services/announcements'

/**
 * An admin publishes straight away. A teacher's newsletter waits for an admin —
 * so nothing reaches every family without a second pair of eyes.
 *
 * A newsletter is addressed to branches: a super admin may send to the whole group or to
 * any selection, an admin only to the branches they cover.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const b = await readBody(event)
  if (!b.title?.trim() || !b.body?.trim())
    throw createError({ statusCode: 400, message: 'A newsletter needs a title and a message.' })

  if (b.classroomId) await assertMyClassroom(actor, Number(b.classroomId))
  const dates = runDates(b.startsOn, b.endsOn)
  const image_file_id = await attachableImage(b.imageFileId, actor.id)

  const scope = await resolveScope(event)
  const targeting = resolveTargeting(b, scope)
  const publishNow = isAdmin(actor)

  const a = await prisma.announcement.create({
    data: {
      title: b.title.trim(), body: b.body.trim(),
      audience: b.audience || 'ALL', program: b.program || null,
      classroom_id: b.classroomId ? Number(b.classroomId) : null,
      tone: b.tone || 'INFO', is_banner: !!b.isBanner, pinned: !!b.pinned,
      ...dates, image_file_id,
      created_by: actor.id,
      is_group_wide: targeting.isGroupWide,
      centres: { create: targeting.centreIds.map((centre_id) => ({ centre_id })) },
      status: publishNow ? 'PUBLISHED' : 'PENDING',
      approved_by: publishNow ? actor.id : null,
      approved_at: publishNow ? new Date() : null,
    },
  })

  const aimed = {
    audience: a.audience, program: a.program, classroom_id: a.classroom_id,
    is_group_wide: a.is_group_wide, centreIds: targeting.centreIds,
  }

  if (!publishNow) {
    // Only the admins who could actually approve this are worth telling.
    const approvers = await adminsFor(targeting.isGroupWide ? null : targeting.centreIds)
    await notify(approvers, {
      title: `Newsletter to approve — "${a.title}"`,
      body: `${actor.full_name} wrote it for ${a.classroom_id ? 'one classroom' : 'everyone'}.`,
      link: '/admin/announcements', kind: 'APPROVAL', entity: 'Announcement', entityId: a.id,
    })
    await record(event, {
      action: 'ANNOUNCEMENT_SUBMITTED', entity: 'Announcement', entityId: a.id,
      entityLabel: a.title, after: { audience: a.audience, status: 'PENDING', ...aimed },
    })
    return { ok: true, id: a.id, status: 'PENDING', notified: approvers.length }
  }

  const targets = await audienceTargets(aimed)
  await notify(targets, { title: a.title, body: a.body.slice(0, 160), link: '/parent/news', kind: 'NEWS', entity: 'Announcement', entityId: a.id })
  await record(event, {
    action: 'ANNOUNCEMENT_PUBLISHED', entity: 'Announcement', entityId: a.id,
    entityLabel: a.title, after: { audience: a.audience, notified: targets.length, ...aimed },
  })
  return { ok: true, id: a.id, status: 'PUBLISHED', notified: targets.length }
})
