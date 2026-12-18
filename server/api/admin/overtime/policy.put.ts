import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'
import { resolveScope, singleCentre, assertInScope } from '~~/server/utils/centre'
import { normalisePolicy, overtimePolicy, saveOvertimePolicy } from '~~/server/services/overtime'

/**
 * Set a branch's closing time and late-pickup prices. A branch admin sets their own:
 * branches keep their own hours. Audited, since it decides what families are charged.
 *
 * A change applies to check-outs from now on; charges already raised keep the price
 * they were raised at.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const scope = await resolveScope(event)
  const centreId = Number(b.centreId) || singleCentre(scope)
  if (!centreId) throw createError({ statusCode: 400, message: 'Choose which branch these prices are for.' })
  assertInScope(scope, centreId)

  const centre = await prisma.centre.findUnique({ where: { id: centreId }, select: { name: true } })
  if (!centre) throw createError({ statusCode: 404, message: 'That branch was not found.' })

  const next = normalisePolicy(b)
  const before = await overtimePolicy(centreId)
  await saveOvertimePolicy(centreId, next)

  const changed = diff(before, next)
  await record(event, {
    action: 'OVERTIME_POLICY_CHANGED', severity: 'WARNING', entity: 'Centre',
    entityId: centreId, entityLabel: centre.name, centreId,
    before: changed.before, after: changed.after,
  })
  return { ok: true, centre_id: centreId, ...next }
})
