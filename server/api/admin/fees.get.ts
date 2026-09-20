import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const plans = await prisma.feePlan.findMany({ include: { classroom: true }, orderBy: { id: 'asc' } })
  return plans.map((p) => ({ ...p, amount: Number(p.amount), classroom: p.classroom?.name ?? null }))
})
