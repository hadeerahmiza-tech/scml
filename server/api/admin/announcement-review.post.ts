import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify } from '~~/server/services/notify'
import { resolveScope } from '~~/server/utils/centre'
import { audienceTargets, canApprove, targetingOf } from '~~/server/services/announcements'
import { today } from '~~/server/utils/time'

export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const { id, approve, reason, title, body } = await readBody(event)
  const a = await prisma.announcement.findUnique({
    where: { id: Number(id) }, include: { centres: true },
  })
  if (!a) throw createError({ statusCode: 404, message: 'That newsletter was not found.' })
  if (a.status !== 'PENDING') throw createError({ statusCode: 400, message: 'That newsletter has already been reviewed.' })

  // An admin releases only what is aimed at a branch they cover. Anything addressed to
  // the whole group is a super admin's to approve — previously any admin could approve
  // anything, including a newsletter going to every family.
  const scope = await resolveScope(event)
  const targeting = targetingOf(a)
  if (!canApprove(targeting, scope))
    throw createError({ statusCode: 403, message: 'That newsletter is for another branch.' })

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

  // Publishing something already over would notify every family about old news.
  if (!a.ends_on || a.ends_on < today())
    throw createError({ statusCode: 400, message: 'Set a last day that has not passed before publishing.' })

  const edits: Record<string, any> = {}
  if (title?.trim() && title.trim() !== a.title) edits.title = title.trim()
  if (body?.trim() && body.trim() !== a.body) edits.body = body.trim()

  const published = await prisma.announcement.update({
    where: { id: a.id },
    data: { status: 'PUBLISHED', approved_by: actor.id, approved_at: new Date(), ...edits },
  })
  const targets = await audienceTargets({
    audience: published.audience, program: published.program,
    classroom_id: published.classroom_id, ...targeting,
  })

  await notify(targets, { title: published.title, body: published.body.slice(0, 160), link: '/parent/news', kind: 'NEWS', entity: 'Announcement', entityId: published.id })
  await notify([a.created_by], {
    title: `Your newsletter "${a.title}" is live`,
    body: `${targets.length} families were notified.`, link: '/admin/announcements', kind: 'APPROVAL',
  })
  await record(event, {
    action: 'ANNOUNCEMENT_APPROVED', entity: 'Announcement', entityId: a.id,
    entityLabel: published.title, after: { notified: targets.length, edited: Object.keys(edits).length > 0 },
  })
  return { ok: true, notified: targets.length }
})
