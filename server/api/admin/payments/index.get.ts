import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, centreWhere } from '~~/server/utils/centre'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const status = String(getQuery(event).status || 'PENDING')
  const scope = await resolveScope(event)
  const rows = await prisma.payment.findMany({
    where: {
      ...(status === 'ALL' ? {} : { status: status as any }),
      // A payment hangs off an invoice, which is where its branch lives.
      invoice: { ...centreWhere(scope) },
    },
    orderBy: { id: 'desc' }, take: 200,
    include: { invoice: { include: { child: true } } },
  })
  return rows.map((p) => ({
    id: p.id, amount: Number(p.amount), method: p.method, reference: p.reference,
    paid_at: p.paid_at, status: p.status, receipt_no: p.receipt_no,
    rejection_reason: p.rejection_reason,
    invoice_no: p.invoice.invoice_no, child: p.invoice.child.full_name,
    invoice_total: Number(p.invoice.total),
  }))
})
