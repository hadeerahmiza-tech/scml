import { requireStaff, isAdmin } from '~~/server/utils/auth'
import { planForStaff, rpaView } from '~~/server/services/activityPlan'

/** One RPA, written ahead or attached to its activity. Staff only. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { plan, activity } = await planForStaff(actor, Number(getRouterParam(event, 'planId')))
  return { ...(await rpaView(activity ? activity.plan : plan, activity)), canReview: isAdmin(actor) }
})
