import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildren(actor.id)
  const invoices = await prisma.invoice.findMany({
    where: { child_id: { in: kids.map((k) => k!.id) }, status: { not: 'CANCELLED' } },
    orderBy: { id: 'desc' },
    include: { child: true, items: true, payments: { orderBy: { id: 'desc' } } },
  })
  const settings = await prisma.setting.findMany({ where: { key: { in: ['bank_name', 'bank_account', 'bank_holder', 'duitnow'] } } })
  return {
    bank: Object.fromEntries(settings.map((s) => [s.key, s.value])),
    rows: invoices.map((i) => ({
      id: i.id, invoice_no: i.invoice_no, child: i.child.full_name, child_id: i.child_id,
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
