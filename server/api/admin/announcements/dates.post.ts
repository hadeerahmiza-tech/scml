import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope } from '~~/server/utils/centre'
import { today } from '~~/server/utils/time'
import { canApprove, targetingOf, runDates } from '~~/server/services/announcements'

/**
 * Change the days a newsletter shows to parents — or take it down now (`endNow`), which
 * makes yesterday its last day. Also how a newsletter written before end dates were
 * required gets one.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id, startsOn, endsOn, endNow } = await readBody(event)
  const a = await prisma.announcement.findUnique({ where: { id: Number(id) }, include: { centres: true } })
  if (!a || a.deleted_at) throw createError({ statusCode: 404, message: 'Newsletter not found.' })
  // The same rule as approving and deleting: an admin answers for their own branches.
  if (!canApprove(targetingOf(a), await resolveScope(event)))
    throw createError({ statusCode: 403, message: 'That newsletter reaches another branch, so only a super admin can change it.' })

  const data = endNow
    ? { ends_on: new Date(today().getTime() - 24 * 3600 * 1000) }
    : runDates(startsOn === undefined ? a.starts_on?.toISOString() : startsOn, endsOn)

  const updated = await prisma.announcement.update({ where: { id: a.id }, data })
  await record(event, {
    action: 'ANNOUNCEMENT_DATES_CHANGED', entity: 'Announcement', entityId: a.id, entityLabel: a.title,
    before: { starts_on: a.starts_on, ends_on: a.ends_on },
    after: { starts_on: updated.starts_on, ends_on: updated.ends_on, ended_now: !!endNow },
  })
  return { ok: true, starts_on: updated.starts_on, ends_on: updated.ends_on }
})
