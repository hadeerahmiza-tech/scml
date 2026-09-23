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

/** Every plan that applies to this child — a child-specific fee always applies; a classroom/program
 *  plan applies unless the child is in its excluded_child_ids; at most one catch-all (no program/classroom/child). */
function plansForChild(plans: any[], child: { id: number; classroom_id: number | null; program: string | null }) {
  return plans.filter((p) => {
    const excluded = p.excluded_child_ids ?? []
    if (p.child_id) return p.child_id === child.id
    if (p.classroom_id) return p.classroom_id === child.classroom_id && !excluded.includes(child.id)
    if (p.program) return p.program === child.program && !excluded.includes(child.id)
    return true // catch-all
  })
}

/** Preview or create one invoice per active child for a month. Idempotent by (child, year, month).
 *  A child can now be billed by several plans at once (their normal plan plus e.g. a one-off activity fee). */
export async function generateInvoices(year: number, month: number, commit: boolean, userId: number) {
  const children = await prisma.child.findMany({
    where: { status: 'ACTIVE', deleted_at: null }, include: { classroom: true },
  })
  const plans = await prisma.feePlan.findMany({ where: { is_active: true } })
  const existing = await prisma.invoice.findMany({ where: { period_year: year, period_month: month } })
  const already = new Set(existing.map((i) => i.child_id))

  // A ONE_OFF plan must only ever bill a child once, regardless of which month generation runs in.
  const oneOffPlanIds = plans.filter((p) => p.cycle === 'ONE_OFF').map((p) => p.id)
  const alreadyBilledOneOff = oneOffPlanIds.length
    ? new Set(
        (await prisma.invoiceItem.findMany({ where: { fee_plan_id: { in: oneOffPlanIds } }, include: { invoice: true } }))
          .map((it) => `${it.fee_plan_id}:${it.invoice.child_id}`)
      )
    : new Set<string>()

  const preview: any[] = []
  for (const child of children) {
    if (already.has(child.id)) {
      preview.push({ child_id: child.id, child: child.full_name, status: 'already invoiced', amount: null })
      continue
    }
    const matched = plansForChild(plans, child)
      .filter((p) => p.cycle !== 'ONE_OFF' || !alreadyBilledOneOff.has(`${p.id}:${child.id}`))
    if (!matched.length) {
      preview.push({ child_id: child.id, child: child.full_name, status: 'no fee plan', amount: null })
      continue
    }
    const total = matched.reduce((sum, p) => sum + Number(p.amount), 0)
    preview.push({
      child_id: child.id, child: child.full_name, status: 'will create', amount: total,
      plan: matched.map((p) => p.name).join(' + '),
    })

    if (commit) {
      const issued = new Date(Date.UTC(year, month - 1, 1))
      const due = new Date(Date.UTC(year, month - 1, 10))
      await prisma.invoice.create({
        data: {
          invoice_no: await nextInvoiceNo(year), child_id: child.id,
          period_month: month, period_year: year, issued_on: issued, due_on: due,
          subtotal: total, total, status: 'UNPAID', created_by: userId,
          items: { create: matched.map((p) => ({
            fee_plan_id: p.id, label: `${p.name} — ${MONTHS[month - 1]} ${year}`, amount: p.amount,
          })) },
        },
      })
    }
  }
  return preview
}
