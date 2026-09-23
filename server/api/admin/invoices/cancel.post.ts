import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — cancel an invoice (or restore a cancelled one back to unpaid), so it drops out of
 *  billed/collected/outstanding totals. Cannot cancel one that already has an approved payment. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const cancel = b.cancel !== false
  if (!id) throw createError({ statusCode: 400, message: 'Invoice ID is required.' })

  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { payments: true } })
  if (!invoice) throw createError({ statusCode: 404, message: 'Invoice not found.' })

  if (cancel) {
    if (invoice.status === 'CANCELLED') throw createError({ statusCode: 400, message: 'That invoice is already cancelled.' })
    if (invoice.payments.some((p) => p.status === 'APPROVED')) throw createError({ statusCode: 400, message: 'This invoice has an approved payment — it cannot be cancelled.' })
    if (!b.reason?.trim()) throw createError({ statusCode: 400, message: 'Give a reason for cancelling this invoice.' })
  } else if (invoice.status !== 'CANCELLED') {
    throw createError({ statusCode: 400, message: 'That invoice is not cancelled.' })
  }

  const newStatus = cancel ? 'CANCELLED' : (Number(invoice.paid_amount) > 0 ? 'PARTIAL' : 'UNPAID')
  await prisma.invoice.update({ where: { id }, data: { status: newStatus } })

  await record(event, {
    action: cancel ? 'INVOICE_CANCELLED' : 'INVOICE_RESTORED', severity: 'WARNING', entity: 'Invoice',
    entityId: id, entityLabel: invoice.invoice_no, before: { status: invoice.status }, after: { status: newStatus },
    reason: b.reason,
  })

  return { ok: true }
})
