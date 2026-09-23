import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const incident = await prisma.incident.findUnique({ where: { id: Number(id) } })
  if (!incident) throw createError({ statusCode: 404, message: 'Incident not found.' })
  await prisma.incident.update({ where: { id: Number(id) }, data: { deleted_at: new Date() } })
  await record(event, { action: 'INCIDENT_DELETED', severity: 'WARNING', entity: 'Incident', entityId: Number(id) })
  return { ok: true }
})
