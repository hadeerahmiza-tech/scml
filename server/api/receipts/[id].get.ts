import { readActor, isAdmin } from '~~/server/utils/auth'
import { resolveScope, isInScope } from '~~/server/utils/centre'
import { assertMyChild } from '~~/server/utils/scope'
import { loadReceipt, renderReceiptPdf } from '~~/server/services/receipt'

/**
 * Download the official receipt for an approved payment.
 *
 * Open to a guardian of the child, and to an admin of the branch that issued the invoice.
 * A teacher with their own child here gets in as that child's guardian, nothing more.
 */
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Please sign in to continue.' })
  const id = Number(getRouterParam(event, 'id'))
  if (!id) throw createError({ statusCode: 400, message: 'Receipt ID is required.' })

  const payment = await loadReceipt(id)
  const asAdmin = isAdmin(actor) && isInScope(await resolveScope(event), payment.invoice.centre_id)
  if (!asAdmin) await assertMyChild(actor.id, payment.invoice.child_id)

  const pdf = await renderReceiptPdf(payment)
  setHeader(event, 'Content-Type', 'application/pdf')
  setHeader(event, 'Content-Disposition', `attachment; filename="${payment.receipt_no}.pdf"`)
  setHeader(event, 'Content-Length', pdf.length)
  setHeader(event, 'Cache-Control', 'private, no-store')
  return Buffer.from(pdf)
})
