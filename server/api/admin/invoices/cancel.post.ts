import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — cancel/exclude an invoice, including an already-paid one (e.g. billed in error),
 *  or restore a cancelled one back to what it was before. A cancelled invoice drops out of the
 *  parent's own invoice list and out of billed/collected/outstanding totals; restoring brings it
 *  back exactly as it was. Always requires a reason, which lands in the audit trail. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const cancel = b.cancel !== false
  if (!id) throw createError({ statusCode: 400, message: 'Invoice ID is required.' })
  if (!b.reason?.trim()) throw createError({ statusCode: 400, message: `Give a reason for ${cancel ? 'cancelling' : 'restoring'} this invoice.` })

  const invoice = await prisma.invoice.findUnique({ where: { id } })
  if (!invoice) throw createError({ statusCode: 404, message: 'Invoice not found.' })

  if (cancel && invoice.status === 'CANCELLED') throw createError({ statusCode: 400, message: 'That invoice is already cancelled.' })
  if (!cancel && invoice.status !== 'CANCELLED') throw createError({ statusCode: 400, message: 'That invoice is not cancelled.' })

  // Restoring recomputes UNPAID/PARTIAL/PAID from what was actually paid — not just "back to unpaid" —
  // so a fully-paid invoice that gets cancelled by mistake comes back exactly as PAID.
  const paid = Number(invoice.paid_amount)
  const restoredStatus = paid <= 0 ? 'UNPAID' : paid >= Number(invoice.total) ? 'PAID' : 'PARTIAL'
  const newStatus = cancel ? 'CANCELLED' : restoredStatus

  await prisma.invoice.update({ where: { id }, data: { status: newStatus } })

  await record(event, {
    action: cancel ? 'INVOICE_CANCELLED' : 'INVOICE_RESTORED', severity: 'WARNING', entity: 'Invoice',
    entityId: id, entityLabel: invoice.invoice_no, before: { status: invoice.status }, after: { status: newStatus },
    reason: b.reason,
  })

  return { ok: true }
})
