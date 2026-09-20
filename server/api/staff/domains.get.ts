import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireStaff(event)
  return prisma.learningDomain.findMany({ orderBy: { sort_order: 'asc' } })
})
