import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, assertInScope } from '~~/server/utils/centre'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const obs = await prisma.observation.findUnique({ where: { id: Number(id) }, include: { child: true } })
  if (!obs) throw createError({ statusCode: 404, message: 'Observation not found.' })
  assertInScope(await resolveScope(event), obs.child.centre_id)
  await prisma.observation.update({ where: { id: Number(id) }, data: { deleted_at: new Date() } })
  await record(event, { action: 'OBSERVATION_DELETED', entity: 'Observation', entityId: Number(id) })
  return { ok: true }
})
