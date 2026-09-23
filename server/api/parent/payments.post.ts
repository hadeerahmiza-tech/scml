import { requireParent, assertMyChild } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify } from '~~/server/services/notify'

/** "I have paid" — the parent reports a transfer they made elsewhere; admin verifies. */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const b = await readBody(event)
  const invoice = await prisma.invoice.findUnique({ where: { id: Number(b.invoiceId) }, include: { child: true } })
  if (!invoice || invoice.status === 'CANCELLED') throw createError({ statusCode: 404, message: 'That invoice was not found.' })
  await assertMyChild(actor.id, invoice.child_id)

  if (!b.reference?.trim()) throw createError({ statusCode: 400, message: 'Enter the transaction reference from your bank.' })
  if (!b.amount || Number(b.amount) <= 0) throw createError({ statusCode: 400, message: 'Enter the amount you paid.' })

  const open = await prisma.payment.findFirst({ where: { invoice_id: invoice.id, status: 'PENDING' } })
  if (open) throw createError({ statusCode: 409, message: 'A payment for this invoice is already waiting to be checked.' })

  const p = await prisma.payment.create({
    data: {
      invoice_id: invoice.id, amount: Number(b.amount), method: b.method || 'BANK_TRANSFER',
      reference: b.reference.trim(), paid_at: b.paidAt ? new Date(b.paidAt) : new Date(),
      status: 'PENDING', submitted_by: actor.id,
    },
  })
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' } })
  await notify(admins.map((a) => a.id), {
    title: `Payment to verify — ${invoice.invoice_no}`,
    body: `${actor.full_name} reported RM ${Number(b.amount).toFixed(2)} for ${invoice.child.full_name}.`,
    link: '/admin/payments', kind: 'PAYMENT', entity: 'Payment', entityId: p.id,
  })
  await record(event, {
    action: 'PAYMENT_SUBMITTED', entity: 'Payment', entityId: p.id,
    entityLabel: invoice.child.full_name, after: { amount: Number(b.amount), reference: b.reference, method: b.method },
  })
  return { ok: true, id: p.id }
})
