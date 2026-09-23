import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const childId = Number(getQuery(event).childId)
  if (!childId) throw createError({ statusCode: 400, message: 'Choose a child.' })
  return prisma.observation.findMany({
    where: { child_id: childId, deleted_at: null }, orderBy: { observed_on: 'desc' },
    include: { domain: true },
  })
})
