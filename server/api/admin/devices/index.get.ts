import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const devices = await prisma.device.findMany({ orderBy: { id: 'asc' } })
  return devices.map((d) => ({
    id: d.id, name: d.name, location: d.location, firmware: d.firmware, ip: d.ip,
    is_active: d.is_active, last_seen_at: d.last_seen_at, created_at: d.created_at,
    online: !!d.last_seen_at && Date.now() - +d.last_seen_at < 2 * 60 * 1000,
  }))
})
