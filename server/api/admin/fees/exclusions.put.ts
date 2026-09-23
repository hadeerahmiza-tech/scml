import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — change which children in a classroom/programme fee plan are skipped. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'Fee plan ID is required.' })

  const plan = await prisma.feePlan.findUnique({ where: { id } })
  if (!plan) throw createError({ statusCode: 404, message: 'Fee plan not found.' })
  if (plan.child_id) throw createError({ statusCode: 400, message: 'A single-child fee plan has nothing to exclude.' })

  const excludedChildIds = Array.isArray(b.excludedChildIds) ? b.excludedChildIds.map(Number) : []
  await prisma.feePlan.update({ where: { id }, data: { excluded_child_ids: excludedChildIds } })

  await record(event, {
    action: 'FEE_PLAN_CHANGED', severity: 'NOTICE', entity: 'FeePlan', entityId: id, entityLabel: plan.name,
    before: { excluded_child_ids: plan.excluded_child_ids }, after: { excluded_child_ids: excludedChildIds },
  })

  return { ok: true }
})
