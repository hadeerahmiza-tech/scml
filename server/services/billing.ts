import { prisma } from '../utils/prisma'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export async function nextInvoiceNo(year: number) {
  const n = await prisma.invoice.count({ where: { period_year: year } })
  return `SC-INV-${year}-${String(n + 1).padStart(4, '0')}`
}
export async function nextReceiptNo(year: number) {
  const n = await prisma.payment.count({ where: { receipt_no: { not: null } } })
  return `SC-RCP-${year}-${String(n + 1).padStart(4, '0')}`
}

/** Preview or create one invoice per active child for a month. Idempotent by (child, year, month). */
export async function generateInvoices(year: number, month: number, commit: boolean, userId: number) {
  const children = await prisma.child.findMany({
    where: { status: 'ACTIVE', deleted_at: null }, include: { classroom: true },
  })
  const plans = await prisma.feePlan.findMany({ where: { is_active: true } })
  const existing = await prisma.invoice.findMany({ where: { period_year: year, period_month: month } })
  const already = new Set(existing.map((i) => i.child_id))

  const preview: any[] = []
  for (const child of children) {
    if (already.has(child.id)) {
      preview.push({ child_id: child.id, child: child.full_name, status: 'already invoiced', amount: null })
      continue
    }
    const plan = plans.find((p) => p.classroom_id === child.classroom_id)
      || plans.find((p) => p.program === child.program)
      || plans.find((p) => !p.program && !p.classroom_id)
    if (!plan) {
      preview.push({ child_id: child.id, child: child.full_name, status: 'no fee plan', amount: null })
      continue
    }
    preview.push({ child_id: child.id, child: child.full_name, status: 'will create', amount: Number(plan.amount), plan: plan.name })

    if (commit) {
      const issued = new Date(Date.UTC(year, month - 1, 1))
      const due = new Date(Date.UTC(year, month - 1, 10))
      await prisma.invoice.create({
        data: {
          invoice_no: await nextInvoiceNo(year), child_id: child.id,
          period_month: month, period_year: year, issued_on: issued, due_on: due,
          subtotal: plan.amount, total: plan.amount, status: 'UNPAID', created_by: userId,
          items: { create: [{ fee_plan_id: plan.id, label: `${plan.name} — ${MONTHS[month - 1]} ${year}`, amount: plan.amount }] },
        },
      })
    }
  }
  return preview
}
