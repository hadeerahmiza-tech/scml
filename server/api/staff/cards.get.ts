import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

/** Just enough to test the simulator: who has a card assigned, staff side. */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const staff = await prisma.user.findMany({
    where: { nfc_uid: { not: null }, status: 'ACTIVE', role: { in: ['ADMIN', 'TEACHER'] } },
    select: { id: true, full_name: true, nfc_uid: true },
  })
  return staff
})
