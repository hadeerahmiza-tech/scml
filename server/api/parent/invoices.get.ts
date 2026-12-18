import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { getCentreSettings } from '~~/server/utils/settings'
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildren(actor.id)
  const invoices = await prisma.invoice.findMany({
    where: { child_id: { in: kids.map((k) => k!.id) }, status: { not: 'CANCELLED' } },
    orderBy: { id: 'desc' },
    include: {
      child: true, items: true, payments: { orderBy: { id: 'desc' } },
      centre: { select: { id: true, name: true, brand_color: true } },
    },
  })
  // You pay an invoice to the branch that issued it, and each branch collects into its own
  // account — so the details belong to the invoice, not to the family. A parent with a
  // child at each branch would otherwise be shown one branch's account for both.
  const centreIds = [...new Set(invoices.map((i) => i.centre_id))]
  const banks = new Map(
    await Promise.all(centreIds.map(async (cid) => [cid, await getCentreSettings(cid)] as const)),
  )

  // Overtime the centre has charged that no invoice carries yet: the family was told it
  // is coming, so it is shown here until it lands on an invoice.
  const upcoming = await prisma.overtimeCharge.findMany({
    where: { child_id: { in: kids.map((k) => k!.id) }, status: 'CHARGED', invoice_item_id: null },
    orderBy: { date: 'asc' },
    include: { child: { select: { full_name: true, nickname: true } } },
  })

  return {
    upcoming: upcoming.map((c) => ({
      id: c.id, child_id: c.child_id, date: c.date, minutes_late: c.minutes_late, amount: Number(c.amount),
      child: c.child.full_name, child_nickname: c.child.nickname || c.child.full_name.split(' ')[0],
    })),
    // Kept for the single-branch case the payments screen still reads.
    bank: centreIds.length === 1 ? banks.get(centreIds[0]) : {},
    rows: invoices.map((i) => ({
      id: i.id, invoice_no: i.invoice_no, child: i.child.full_name, child_id: i.child_id,
      child_nickname: i.child.nickname || i.child.full_name.split(' ')[0],
      bank: banks.get(i.centre_id) ?? {},
      // The branch that issued it: the family pays that branch, whatever branch the app is
      // coloured for (a family's eldest child decides that).
      centre: { id: i.centre.id, name: i.centre.name, color: i.centre.brand_color },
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
