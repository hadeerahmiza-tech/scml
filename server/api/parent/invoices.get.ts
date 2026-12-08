import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { getCentreSettings } from '~~/server/utils/settings'
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildren(actor.id)
  const invoices = await prisma.invoice.findMany({
    where: { child_id: { in: kids.map((k) => k!.id) }, status: { not: 'CANCELLED' } },
    orderBy: { id: 'desc' },
    include: { child: true, items: true, payments: { orderBy: { id: 'desc' } } },
  })
  // You pay an invoice to the branch that issued it, and each branch collects into its own
  // account — so the details belong to the invoice, not to the family. A parent with a
  // child at each branch would otherwise be shown one branch's account for both.
  const centreIds = [...new Set(invoices.map((i) => i.centre_id))]
  const banks = new Map(
    await Promise.all(centreIds.map(async (cid) => [cid, await getCentreSettings(cid)] as const)),
  )

  return {
    // Kept for the single-branch case the payments screen still reads.
    bank: centreIds.length === 1 ? banks.get(centreIds[0]) : {},
    rows: invoices.map((i) => ({
      id: i.id, invoice_no: i.invoice_no, child: i.child.full_name, child_id: i.child_id,
      child_nickname: i.child.nickname || i.child.full_name.split(' ')[0],
      bank: banks.get(i.centre_id) ?? {},
      period: `${String(i.period_month).padStart(2, '0')}/${i.period_year}`,
      due_on: i.due_on, total: Number(i.total), paid: Number(i.paid_amount), status: i.status,
      items: i.items.map((it) => ({ label: it.label, amount: Number(it.amount) })),
      payments: i.payments.map((p) => ({
        id: p.id, amount: Number(p.amount), method: p.method, reference: p.reference,
        status: p.status, receipt_no: p.receipt_no, rejection_reason: p.rejection_reason, paid_at: p.paid_at,
      })),
    })),
  }
})
