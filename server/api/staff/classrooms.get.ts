import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

/** Every classroom — for the kiosk and attendance pickers, where door duty needs them all. */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const rooms = await prisma.classroom.findMany({ orderBy: { name: 'asc' }, where: { is_active: true }, include: { centre: true } })
  // The branch lets a picker that spans branches group same-named rooms under each.
  return rooms.map((r) => ({ id: r.id, name: r.name, program: r.program, centre_id: r.centre_id, branch: r.centre.name }))
})
