import { requireStaff, isAdmin } from '~~/server/utils/auth'
import { activityForStaff, rpaView } from '~~/server/services/activityPlan'

/** An activity's RPA, for the form and the printed copy. Staff only. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const activity = await activityForStaff(actor, Number(getRouterParam(event, 'id')))
  return { ...(await rpaView(activity.plan, activity)), canReview: isAdmin(actor) }
})
