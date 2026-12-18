import { requireStaff, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { activityForStaff, rpaView, planFieldsFrom, changes } from '~~/server/services/activityPlan'

/**
 * Save the RPA for an activity (written after it). A change after it was reviewed clears
 * the review, so what is shown as "Disemak oleh" is always what the reviewer actually read.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const activity = await activityForStaff(actor, Number(getRouterParam(event, 'id')))
  const data = planFieldsFrom(await readBody(event))
  if (!Object.keys(data).length) throw createError({ statusCode: 400, message: 'Nothing to save.' })

  const before = activity.plan
  if (!changes(before, data))
    return { ok: true, unchanged: true, ...(await rpaView(before, activity)), canReview: isAdmin(actor) }

  const reviewCleared = !!before?.reviewed_at
  await prisma.activityPlan.upsert({
    where: { activity_id: activity.id },
    create: {
      activity_id: activity.id, centre_id: activity.centre_id, classroom_id: activity.classroom_id,
      date: activity.date, title: activity.title, created_by: actor.id,
      ...data, updated_by: actor.id,
    },
    update: { ...data, updated_by: actor.id, ...(reviewCleared ? { reviewed_by: null, reviewed_at: null } : {}) },
  })
  await record(event, {
    action: 'RPA_SAVED', entity: 'Activity', entityId: activity.id, entityLabel: activity.title,
    centreId: activity.centre_id, after: { fields: Object.keys(data), review_cleared: reviewCleared },
  })
  const fresh = await activityForStaff(actor, activity.id)
  return { ok: true, reviewCleared, ...(await rpaView(fresh.plan, fresh)), canReview: isAdmin(actor) }
})
