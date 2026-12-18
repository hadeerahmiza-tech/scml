import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { planForStaff, rpaView } from '~~/server/services/activityPlan'

/** "Disemak oleh" for any RPA, written ahead or attached: an admin marks it, or takes it back. */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const { plan } = await planForStaff(actor, Number(getRouterParam(event, 'planId')))
  const reviewed = (await readBody(event))?.reviewed !== false
  await prisma.activityPlan.update({
    where: { id: plan.id },
    data: reviewed ? { reviewed_by: actor.id, reviewed_at: new Date() } : { reviewed_by: null, reviewed_at: null },
  })
  await record(event, {
    action: reviewed ? 'RPA_REVIEWED' : 'RPA_REVIEW_WITHDRAWN', entity: 'ActivityPlan',
    entityId: plan.id, entityLabel: plan.title, centreId: plan.centre_id,
  })
  const fresh = await planForStaff(actor, plan.id)
  return { ok: true, ...(await rpaView(fresh.activity?.plan ?? fresh.plan, fresh.activity)), canReview: true }
})
