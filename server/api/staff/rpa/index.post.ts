import { requireStaff, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { aheadHeadingFrom, planFieldsFrom, planForStaff, rpaView } from '~~/server/services/activityPlan'

/** Write an RPA ahead of the activity: for a class and a day, with its title and learning areas. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const b = await readBody(event)
  const heading = await aheadHeadingFrom(actor, b)
  const plan = await prisma.activityPlan.create({
    data: { ...heading, ...planFieldsFrom(b), created_by: actor.id, updated_by: actor.id },
  })
  await record(event, {
    action: 'RPA_PLANNED', entity: 'ActivityPlan', entityId: plan.id, entityLabel: plan.title,
    centreId: plan.centre_id, after: { classroom_id: plan.classroom_id, date: heading.date },
  })
  const { plan: full, activity } = await planForStaff(actor, plan.id)
  return { ok: true, ...(await rpaView(full, activity)), canReview: isAdmin(actor) }
})
