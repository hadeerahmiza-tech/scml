import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const a = await prisma.announcement.findUnique({ where: { id: Number(id) } })
  if (!a) throw createError({ statusCode: 404, message: 'Newsletter not found.' })
  await prisma.announcement.update({ where: { id: Number(id) }, data: { deleted_at: new Date() } })
  await record(event, { action: 'ANNOUNCEMENT_DELETED', entity: 'Announcement', entityId: Number(id), entityLabel: a.title })
  return { ok: true }
})
