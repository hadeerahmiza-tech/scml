import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { pickupFor, guardianFor } from '~~/server/utils/visibility'

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const childId = Number(getQuery(event).childId)
  if (!childId) throw createError({ statusCode: 400, message: 'Choose a child.' })
  const child = await prisma.child.findUnique({
    where: { id: childId },
    include: { guardians: true, pickups: { orderBy: { priority: 'asc' } } },
  })
  if (!child) throw createError({ statusCode: 404, message: 'Child not found.' })
  return {
    guardians: child.guardians.filter((g) => !g.is_emergency).map((g) => guardianFor(actor, g)),
    emergency: child.guardians.filter((g) => g.is_emergency).map((g) => guardianFor(actor, g)),
    pickups: child.pickups.map((p) => pickupFor(actor, p)),
  }
})
