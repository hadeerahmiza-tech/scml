import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'
import { resolveScope, singleCentre, assertInScope } from '~~/server/utils/centre'
import { CENTRE_KEYS, getCentreSettings } from '~~/server/utils/settings'

/**
 * Set the bank account a branch collects into.
 *
 * Audited at WARNING and the account number masked in the log: this is the number
 * families are told to pay, so a quiet change to it is the one thing here worth being
 * able to trace afterwards.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)

  const scope = await resolveScope(event)
  const centreId = Number(b.centreId) || singleCentre(scope)
  if (!centreId) throw createError({ statusCode: 400, message: 'Choose which branch these details are for.' })
  assertInScope(scope, centreId)

  const centre = await prisma.centre.findUnique({ where: { id: centreId }, select: { name: true } })
  if (!centre) throw createError({ statusCode: 404, message: 'That branch was not found.' })

  const keys = CENTRE_KEYS.filter((k) => k in b)
  if (!keys.length) throw createError({ statusCode: 400, message: 'Nothing to change.' })

  const before = await getCentreSettings(centreId)

  for (const key of keys) {
    const raw = String(b[key] ?? '').trim()
    if (!raw) {
      await prisma.centreSetting.deleteMany({ where: { centre_id: centreId, key } })
      continue
    }
    await prisma.centreSetting.upsert({
      where: { centre_id_key: { centre_id: centreId, key } },
      update: { value: raw },
      create: { centre_id: centreId, key, value: raw },
    })
  }

  const after = await getCentreSettings(centreId)
  const changed = diff(before, after)

  await record(event, {
    action: 'CENTRE_SETTING_CHANGED', severity: 'WARNING', entity: 'Centre',
    entityId: centreId, entityLabel: centre.name,
    before: changed.before, after: changed.after,
  })

  return { ok: true, ...after }
})
