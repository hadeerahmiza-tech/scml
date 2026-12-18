import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { planForStaff } from '~~/server/services/activityPlan'

/** Remove an RPA that is still waiting for its activity. One attached to an activity stays. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { plan } = await planForStaff(actor, Number(getRouterParam(event, 'planId')))
  if (plan.activity_id)
    throw createError({ statusCode: 400, message: 'This RPA belongs to a recorded activity, so it cannot be removed.' })
  await prisma.activityPlan.deleteMany({ where: { id: plan.id, activity_id: null } })
  await record(event, {
    action: 'RPA_DELETED', entity: 'ActivityPlan', entityId: plan.id, entityLabel: plan.title, centreId: plan.centre_id,
  })
  return { ok: true }
})
