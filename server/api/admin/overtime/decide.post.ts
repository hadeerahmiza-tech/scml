import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notifyParentsOfCharge, rm } from '~~/server/services/overtime'
// Imported explicitly: Nitro auto-imports server/utils only, not the app-side utils/ dir.
import { childTopName } from '~~/utils/name'

/**
 * Charge or waive a late pickup.
 *
 * CHARGE sets the price (the tiers' price unless the admin changes it) and tells the
 * family it will be on their next invoice. WAIVE drops it; the family hears only if they
 * had already been told of a charge. Either can be changed until the charge is on an
 * invoice — after that the invoice is the record, and cancelling it is the way back.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const decision = String(b.decision || '').toUpperCase()
  if (decision !== 'CHARGE' && decision !== 'WAIVE')
    throw createError({ statusCode: 400, message: 'Choose to charge or waive.' })

  // Scoped: a charge at another branch is not found.
  const charge = await prisma.overtimeCharge.findUnique({ where: { id: Number(b.id) }, include: { child: true } })
  if (!charge) throw createError({ statusCode: 404, message: 'That overtime charge was not found.' })
  if (charge.invoice_item_id)
    throw createError({ statusCode: 400, message: 'That overtime charge is already on an invoice, so it can no longer be changed.' })

  const note = String(b.note ?? '').trim().slice(0, 500) || null
  let amount = Number(charge.amount)
  if (decision === 'CHARGE') {
    if (b.amount != null && b.amount !== '') amount = Math.round(Number(b.amount) * 100) / 100
    if (!(amount > 0) || amount > 10000)
      throw createError({ statusCode: 400, message: 'Enter an overtime amount more than RM 0 and at most RM 10000.' })
  }
  const status = decision === 'CHARGE' ? 'CHARGED' as const : 'WAIVED' as const
  if (charge.status === status && Number(charge.amount) === amount && (charge.note ?? null) === note)
    return { ok: true, unchanged: true }

  // Guarded on what was read, so two admins deciding at once cannot both win, and a
  // charge billed in between is not changed under the invoice.
  const done = await prisma.overtimeCharge.updateMany({
    where: { id: charge.id, status: charge.status, invoice_item_id: null },
    data: { status, amount, note, decided_by: actor.id, decided_at: new Date() },
  })
  if (!done.count)
    throw createError({ statusCode: 409, message: 'Someone else has just changed this overtime charge. Reload and check it.' })

  const name = childTopName(charge.child)
  const after = { ...charge, amount }
  if (status === 'CHARGED') await notifyParentsOfCharge(after, name, 'CHARGED')
  else if (charge.status === 'CHARGED') await notifyParentsOfCharge(charge, name, 'WITHDRAWN')

  await record(event, {
    action: status === 'CHARGED' ? 'OVERTIME_CHARGED' : 'OVERTIME_WAIVED',
    severity: 'NOTICE', entity: 'OvertimeCharge', entityId: charge.id,
    entityLabel: charge.child.full_name, centreId: charge.centre_id,
    before: { status: charge.status, amount: rm(charge.amount) },
    after: { status, amount: rm(amount), minutes_late: charge.minutes_late, note },
  })
  return { ok: true, status, amount }
})
