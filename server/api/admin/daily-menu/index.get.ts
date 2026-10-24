import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { date } = getQuery(event)
  const d = date ? new Date(date as string) : new Date()
  const iso = d.toISOString().slice(0, 10)

  return prisma.dailyMenu.findMany({
    where: { date: new Date(iso) },
    orderBy: { meal_slot: 'asc' },
  })
})
