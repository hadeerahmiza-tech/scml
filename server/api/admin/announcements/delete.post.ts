import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope } from '~~/server/utils/centre'
import { canApprove, targetingOf } from '~~/server/services/announcements'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const a = await prisma.announcement.findUnique({ where: { id: Number(id) }, include: { centres: true } })
  if (!a) throw createError({ statusCode: 404, message: 'Newsletter not found.' })
  // The same rule as approving: a branch admin answers for their own branches' newsletters,
  // and a group-wide one is a super admin's.
  if (!canApprove(targetingOf(a), await resolveScope(event)))
    throw createError({ statusCode: 403, message: 'That newsletter reaches another branch, so only a super admin can delete it.' })
  await prisma.announcement.update({ where: { id: Number(id) }, data: { deleted_at: new Date() } })
  await record(event, { action: 'ANNOUNCEMENT_DELETED', entity: 'Announcement', entityId: Number(id), entityLabel: a.title })
  return { ok: true }
})
