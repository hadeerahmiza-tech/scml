import { requireStaff, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { aheadHeadingFrom, planFieldsFrom, planForStaff, rpaView, changes } from '~~/server/services/activityPlan'

/**
 * Save an RPA. While it waits for its activity its class, day, title and learning areas can
 * change too; once attached, those are the activity's. A change clears a review.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { plan } = await planForStaff(actor, Number(getRouterParam(event, 'planId')))
  const b = await readBody(event)
  const data: Record<string, any> = planFieldsFrom(b)
  if (!plan.activity_id && 'title' in (b || {})) Object.assign(data, await aheadHeadingFrom(actor, b))
  if (!Object.keys(data).length) throw createError({ statusCode: 400, message: 'Nothing to save.' })

  if (changes(plan, data)) {
    const reviewCleared = !!plan.reviewed_at
    await prisma.activityPlan.update({
      where: { id: plan.id },
      data: { ...data, updated_by: actor.id, ...(reviewCleared ? { reviewed_by: null, reviewed_at: null } : {}) },
    })
    await record(event, {
      action: 'RPA_SAVED', entity: 'ActivityPlan', entityId: plan.id, entityLabel: data.title ?? plan.title,
      centreId: data.centre_id ?? plan.centre_id, after: { fields: Object.keys(data), review_cleared: reviewCleared },
    })
    const fresh = await planForStaff(actor, plan.id)
    return { ok: true, reviewCleared, ...(await rpaView(fresh.activity?.plan ?? fresh.plan, fresh.activity)), canReview: isAdmin(actor) }
  }
  const same = await planForStaff(actor, plan.id)
  return { ok: true, unchanged: true, ...(await rpaView(same.activity?.plan ?? same.plan, same.activity)), canReview: isAdmin(actor) }
})
