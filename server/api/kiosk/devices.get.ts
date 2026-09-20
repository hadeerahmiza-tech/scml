import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const devices = await prisma.device.findMany({ orderBy: { id: 'asc' } })
  return devices.map(d => ({
    id: d.id, name: d.name, location: d.location, last_seen_at: d.last_seen_at,
    online: !!d.last_seen_at && Date.now() - +d.last_seen_at < 2 * 60 * 1000,
  }))
})
