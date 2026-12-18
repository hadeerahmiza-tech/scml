import { requireAdmin } from '~~/server/utils/auth'
import { resolveScope, singleCentre, assertInScope } from '~~/server/utils/centre'
import { overtimePolicy } from '~~/server/services/overtime'

/** A branch's closing time and late-pickup prices. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const scope = await resolveScope(event)
  const asked = Number(getQuery(event).centreId) || singleCentre(scope)
  if (!asked) throw createError({ statusCode: 400, message: 'Choose a branch.' })
  assertInScope(scope, asked)
  return { centre_id: asked, ...(await overtimePolicy(asked)) }
})
