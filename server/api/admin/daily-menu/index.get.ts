import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { date, centre_id } = getQuery(event)
  const d = date ? new Date(date as string) : new Date()
  const iso = d.toISOString().slice(0, 10)

  const where: any = { date: new Date(iso) }
  if (centre_id) where.centre_id = Number(centre_id)

  return prisma.dailyMenu.findMany({
    where,
    orderBy: { meal_slot: 'asc' },
  })
})
