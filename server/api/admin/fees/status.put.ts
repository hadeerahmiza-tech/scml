import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — deactivate/reactivate a fee plan. Invoice generation only picks up active plans. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const active = !!b.active
  if (!id) throw createError({ statusCode: 400, message: 'Fee plan ID is required.' })

  const plan = await prisma.feePlan.findUnique({ where: { id } })
  if (!plan) throw createError({ statusCode: 404, message: 'Fee plan not found.' })

  await prisma.feePlan.update({ where: { id }, data: { is_active: active } })

  await record(event, {
    action: active ? 'FEE_PLAN_ACTIVATED' : 'FEE_PLAN_DEACTIVATED', severity: 'WARNING', entity: 'FeePlan',
    entityId: id, entityLabel: plan.name, before: { is_active: plan.is_active }, after: { is_active: active },
  })

  return { ok: true }
})
