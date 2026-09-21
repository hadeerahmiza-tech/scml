import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  return prisma.greetingMessage.findMany({ orderBy: [{ category: 'asc' }, { id: 'asc' }] })
})
