import { requireDevice } from '~~/server/utils/deviceAuth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  const device = await requireDevice(event)
  const { firmware, ip } = await readBody(event) || {}
  await prisma.device.update({ where: { id: device.id }, data: { last_seen_at: new Date(), firmware, ip } })
  return { ok: true, server_time: new Date().toISOString() }
})
