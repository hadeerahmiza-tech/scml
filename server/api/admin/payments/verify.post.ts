import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, assertInScope } from '~~/server/utils/centre'
import { record } from '~~/server/utils/audit'
import { notify, parentsForChild } from '~~/server/services/notify'
import { nextReceiptNo } from '~~/server/services/billing'

/** Admin verifies what the parent says they paid. Money never moves in this system. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id, approve, reason } = await readBody(event)
  const payment = await prisma.payment.findUnique({
    where: { id: Number(id) }, include: { invoice: { include: { child: true } } },
  })
  if (!payment) throw createError({ statusCode: 404, message: 'That payment was not found.' })
  // The branch lives on the invoice, so it has to be checked by hand here.
  assertInScope(await resolveScope(event), payment.invoice.centre_id)
  if (payment.status !== 'PENDING') throw createError({ statusCode: 400, message: 'That payment has already been decided.' })

  if (approve) {
    const paid = Number(payment.invoice.paid_amount) + Number(payment.amount)
    const total = Number(payment.invoice.total)
    const receipt = await nextReceiptNo(payment.invoice.period_year, payment.invoice.centre_id)
    await prisma.$transaction([
      prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'APPROVED', approved_at: new Date(), receipt_no: receipt },
      }),
      prisma.invoice.update({
        where: { id: payment.invoice_id },
        data: { paid_amount: paid, status: paid >= total ? 'PAID' : 'PARTIAL' },
      }),
    ])
    await notify(await parentsForChild(payment.invoice.child_id), {
      title: `Payment received — ${payment.invoice.invoice_no}`,
      body: `RM ${Number(payment.amount).toFixed(2)} confirmed. Receipt ${receipt} can be downloaded from Fees.`,
      link: '/parent/payments', kind: 'PAYMENT', entity: 'Payment', entityId: payment.id,
    })
    await record(event, {
      action: 'PAYMENT_APPROVED', severity: 'WARNING', entity: 'Payment', entityId: payment.id,
      entityLabel: payment.invoice.child.full_name, after: { amount: Number(payment.amount), receipt },
    })
    return { ok: true, receipt }
  }

  if (!reason?.trim()) throw createError({ statusCode: 400, message: 'Give a reason so the parent knows what to fix.' })
  await prisma.payment.update({ where: { id: payment.id }, data: { status: 'REJECTED', rejection_reason: reason } })
  await prisma.invoice.update({ where: { id: payment.invoice_id }, data: { status: 'UNPAID' } })
  await notify(await parentsForChild(payment.invoice.child_id), {
    title: `Payment could not be confirmed — ${payment.invoice.invoice_no}`,
    body: reason, link: '/parent/payments', kind: 'PAYMENT', entity: 'Payment', entityId: payment.id,
  })
  await record(event, {
    action: 'PAYMENT_REJECTED', severity: 'WARNING', entity: 'Payment', entityId: payment.id,
    entityLabel: payment.invoice.child.full_name, reason,
  })
  return { ok: true }
})
