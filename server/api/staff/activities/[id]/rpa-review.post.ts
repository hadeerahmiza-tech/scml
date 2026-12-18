import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { activityForStaff, rpaView } from '~~/server/services/activityPlan'

/** "Disemak oleh": an admin marks the RPA reviewed (their name and today), or takes it back. */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const activity = await activityForStaff(actor, Number(getRouterParam(event, 'id')))
  if (!activity.plan) throw createError({ statusCode: 400, message: 'There is no RPA to review yet. The teacher fills it in first.' })
  const reviewed = (await readBody(event))?.reviewed !== false

  await prisma.activityPlan.update({
    where: { activity_id: activity.id },
    data: reviewed ? { reviewed_by: actor.id, reviewed_at: new Date() } : { reviewed_by: null, reviewed_at: null },
  })
  await record(event, {
    action: reviewed ? 'RPA_REVIEWED' : 'RPA_REVIEW_WITHDRAWN', entity: 'Activity',
    entityId: activity.id, entityLabel: activity.title, centreId: activity.centre_id,
  })
  const fresh = await activityForStaff(actor, activity.id)
  return { ok: true, ...(await rpaView(fresh.plan, fresh)), canReview: true }
})
