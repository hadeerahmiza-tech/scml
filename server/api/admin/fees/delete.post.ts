import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — permanently removes a fee plan. Past invoice items keep their own label/amount
 *  and simply lose the link back to this plan (the FK is ON DELETE SET NULL), so old invoices
 *  are unaffected. For a plan you might reuse later, deactivate it instead. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const planId = Number(id)
  const plan = await prisma.feePlan.findUnique({ where: { id: planId } })
  if (!plan) throw createError({ statusCode: 404, message: 'Fee plan not found.' })

  await prisma.feePlan.delete({ where: { id: planId } })

  await record(event, {
    action: 'FEE_PLAN_DELETED', severity: 'WARNING', entity: 'FeePlan',
    entityId: planId, entityLabel: plan.name, before: { amount: Number(plan.amount), cycle: plan.cycle },
  })

  return { ok: true }
})
