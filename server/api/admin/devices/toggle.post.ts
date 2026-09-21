import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id, active } = await readBody(event)
  const device = await prisma.device.update({ where: { id: Number(id) }, data: { is_active: !!active } })
  await record(event, {
    action: active ? 'DEVICE_ENABLED' : 'DEVICE_KEY_REVOKED', severity: 'WARNING',
    entity: 'Device', entityId: device.id, entityLabel: device.name,
  })
  return { ok: true }
})
