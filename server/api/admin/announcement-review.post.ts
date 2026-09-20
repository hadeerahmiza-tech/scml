import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, parentsForClassroom } from '~~/server/services/notify'

export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const { id, approve, reason } = await readBody(event)
  const a = await prisma.announcement.findUnique({ where: { id: Number(id) } })
  if (!a) throw createError({ statusCode: 404, message: 'That newsletter was not found.' })
  if (a.status !== 'PENDING') throw createError({ statusCode: 400, message: 'That newsletter has already been reviewed.' })

  if (!approve) {
    if (!reason?.trim()) throw createError({ statusCode: 400, message: 'Give a reason so the teacher knows what to change.' })
    await prisma.announcement.update({
      where: { id: a.id },
      data: { status: 'REJECTED', approved_by: actor.id, approved_at: new Date(), rejection_reason: reason },
    })
    await notify([a.created_by], {
      title: `Your newsletter "${a.title}" was sent back`,
      body: reason, link: '/admin/announcements', kind: 'APPROVAL', entity: 'Announcement', entityId: a.id,
    })
    await record(event, {
      action: 'ANNOUNCEMENT_REJECTED', severity: 'WARNING', entity: 'Announcement',
      entityId: a.id, entityLabel: a.title, reason,
    })
    return { ok: true }
  }

  const published = await prisma.announcement.update({
    where: { id: a.id },
    data: { status: 'PUBLISHED', approved_by: actor.id, approved_at: new Date() },
  })
  const targets = published.audience === 'CLASSROOM' && published.classroom_id
    ? await parentsForClassroom(published.classroom_id)
    : [...new Set((await prisma.childGuardian.findMany({ where: { user_id: { not: null } } })).map((g) => g.user_id!))]

  await notify(targets, { title: published.title, body: published.body.slice(0, 160), link: '/parent/news', kind: 'NEWS', entity: 'Announcement', entityId: published.id })
  await notify([a.created_by], {
    title: `Your newsletter "${a.title}" is live`,
    body: `${targets.length} families were notified.`, link: '/admin/announcements', kind: 'APPROVAL',
  })
  await record(event, {
    action: 'ANNOUNCEMENT_APPROVED', entity: 'Announcement', entityId: a.id,
    entityLabel: a.title, after: { notified: targets.length },
  })
  return { ok: true, notified: targets.length }
})
