import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const q = getQuery(event)
  const where: any = {}
  if (q.status) where.status = String(q.status)
  const invoices = await prisma.invoice.findMany({
    where, orderBy: { id: 'desc' }, take: 200,
    include: { child: { include: { classroom: true } }, payments: true },
  })
  const agg = await prisma.invoice.findMany({ select: { total: true, paid_amount: true, status: true } })
  const billable = agg.filter(i => i.status !== 'CANCELLED')
  return {
    summary: {
      billed: billable.reduce((s, i) => s + Number(i.total), 0),
      collected: billable.reduce((s, i) => s + Number(i.paid_amount), 0),
      outstanding: agg.filter(i => i.status !== 'PAID' && i.status !== 'CANCELLED').reduce((s, i) => s + (Number(i.total) - Number(i.paid_amount)), 0),
      unpaid: agg.filter(i => i.status === 'UNPAID' || i.status === 'OVERDUE').length,
    },
    rows: invoices.map((i) => ({
      id: i.id, invoice_no: i.invoice_no, child: i.child.full_name, classroom: i.child.classroom?.name,
      period: `${String(i.period_month).padStart(2, '0')}/${i.period_year}`,
      due_on: i.due_on, total: Number(i.total), paid: Number(i.paid_amount), status: i.status,
      pending_payments: i.payments.filter((p) => p.status === 'PENDING').length,
    })),
  }
})
