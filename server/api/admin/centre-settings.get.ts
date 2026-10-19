import { requireAdmin } from '~~/server/utils/auth'
import { resolveScope, singleCentre, assertInScope } from '~~/server/utils/centre'
import { getCentreSettings } from '~~/server/utils/settings'

/**
 * A branch's own settings — the bank account it collects into.
 *
 * These were previously group-wide, and seeded straight into the database with no screen
 * to edit them. With more than one branch that is no longer tenable: a new branch starts
 * with none, and until someone fills them in its parents have nowhere to pay.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const scope = await resolveScope(event)
  const asked = Number(getQuery(event).centreId) || singleCentre(scope)
  if (!asked) throw createError({ statusCode: 400, message: 'Choose a branch.' })
  assertInScope(scope, asked)

  return { centre_id: asked, ...(await getCentreSettings(asked)) }
})
