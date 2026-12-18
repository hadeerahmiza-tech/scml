import { prisma } from '../utils/prisma'
import { allCentres } from '../utils/prisma.unscoped'
import { invoiceLabel } from './overtime'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

/**
 * Each branch numbers its own invoices and receipts per year, prefixed with its code —
 * KPKM-INV-2026-0001, KPKM-RCP-2026-0001 — so a number is traceable to where it was
 * issued.
 *
 * The next number follows the highest one already issued, never a count: a count drops
 * when an invoice is erased with its child, and the next number then collides with one
 * still on the books. Read across every branch, so the sequence never depends on who ran
 * the billing. Two people issuing at the same moment can still both pick the same next
 * number; the unique index refuses the second, and `withNumberRetry` tries again.
 */
const pad = (n: number) => String(n).padStart(4, '0')
const numbering = () => allCentres('numbering must see every number already issued, at every branch')

async function prefixFor(kind: 'INV' | 'RCP', year: number, centreId: number) {
  const centre = await numbering().centre.findUnique({ where: { id: centreId }, select: { code: true } })
  return `${centre?.code ?? 'SC'}-${kind}-${year}-`
}

/** The highest sequence number issued under a prefix (numeric, so 10000 beats 9999). */
async function lastIssued(kind: 'INV' | 'RCP', prefix: string) {
  const db = numbering()
  const nos = kind === 'INV'
    ? (await db.invoice.findMany({ where: { invoice_no: { startsWith: prefix } }, select: { invoice_no: true } })).map((r) => r.invoice_no)
    : (await db.payment.findMany({ where: { receipt_no: { startsWith: prefix } }, select: { receipt_no: true } })).map((r) => r.receipt_no!)
  return nos.reduce((max, no) => Math.max(max, Number(no.slice(prefix.length)) || 0), 0)
}

export async function nextReceiptNo(year: number, centreId: number) {
  const prefix = await prefixFor('RCP', year, centreId)
  return prefix + pad((await lastIssued('RCP', prefix)) + 1)
}

/** Run `fn`, trying again if a number it used was taken in the meantime. */
export async function withNumberRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await fn() }
    catch (e: any) {
      if (e?.code !== 'P2002' || i >= tries) throw e
    }
  }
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
  // A child has one invoice a month whichever branch issued it — the database holds to that.
  // Read across branches: a child who moved here may already have been billed for this
  // month by the branch they left, which the branch-scoped client would not show, and
  // creating a second would be refused.
  const existing = await allCentres('one invoice per child per month, whichever branch issued it').invoice.findMany({
    where: { period_year: year, period_month: month, child_id: { in: children.map((c) => c.id) } },
    select: { child_id: true },
  })
  const already = new Set(existing.map((i) => i.child_id))

  // A ONE_OFF plan must only ever bill a child once, regardless of which month generation runs in.
  const oneOffPlanIds = plans.filter((p) => p.cycle === 'ONE_OFF').map((p) => p.id)
  const alreadyBilledOneOff = oneOffPlanIds.length
    ? new Set(
        (await prisma.invoiceItem.findMany({ where: { fee_plan_id: { in: oneOffPlanIds } }, include: { invoice: true } }))
          .map((it) => `${it.fee_plan_id}:${it.invoice.child_id}`)
      )
    : new Set<string>()

  // Each branch's next number is looked up once and counted up from there, rather than
  // re-read for every child. A clash (someone else issuing at the same time) drops the
  // branch's counter so the retry reads it afresh.
  const issued_ = new Map<number, { prefix: string; next: number }>()
  async function issueInvoiceNo(centreId: number) {
    let s = issued_.get(centreId)
    if (!s) {
      const prefix = await prefixFor('INV', year, centreId)
      s = { prefix, next: (await lastIssued('INV', prefix)) + 1 }
      issued_.set(centreId, s)
    }
    return s.prefix + pad(s.next++)
  }

  // Overtime an admin has charged and no invoice carries yet, up to the end of this month.
  // It goes onto the child's next invoice generated, so a late pickup in December is billed
  // on January's invoice.
  const periodEnd = new Date(Date.UTC(year, month, 1))
  const charges = await prisma.overtimeCharge.findMany({
    where: {
      status: 'CHARGED', invoice_item_id: null, date: { lt: periodEnd },
      child_id: { in: children.map((c) => c.id) },
    },
    orderBy: { date: 'asc' },
  })
  const chargesOf = new Map<number, typeof charges>()
  for (const c of charges) chargesOf.set(c.child_id, [...(chargesOf.get(c.child_id) || []), c])

  const preview: any[] = []
  for (const child of children) {
    if (already.has(child.id)) {
      preview.push({ child_id: child.id, child: child.full_name, status: 'already invoiced', amount: null })
      continue
    }
    const matched = plansForChild(plans, child)
      .filter((p) => p.cycle !== 'ONE_OFF' || !alreadyBilledOneOff.has(`${p.id}:${child.id}`))
    const ot = chargesOf.get(child.id) || []
    if (!matched.length && !ot.length) {
      preview.push({ child_id: child.id, child: child.full_name, status: 'no fee plan', amount: null })
      continue
    }
    const overtime = ot.reduce((sum, c) => sum + Number(c.amount), 0)
    const total = matched.reduce((sum, p) => sum + Number(p.amount), 0) + overtime
    preview.push({
      child_id: child.id, child: child.full_name, status: 'will create', amount: total,
      plan: matched.map((p) => p.name).join(' + '),
      overtime: overtime || null, overtime_count: ot.length,
    })

    if (commit) {
      // One child's failure is reported on their row and the rest carry on, so a single
      // problem never leaves the whole branch unbilled with nothing said.
      const row = preview[preview.length - 1]
      try {
        await createInvoice(child, matched, ot, total)
        row.status = 'created'
      } catch (e: any) {
        row.status = 'failed'
        row.error = e?.code === 'P2002' && String(e?.meta?.target ?? '').includes('child_id')
          ? 'This child already has an invoice for this month.'
          : (e?.statusCode && e?.message) || 'This invoice could not be created.'
        console.error('[billing] invoice for child', child.id, 'failed', e)
      }
    }
  }

  async function createInvoice(child: any, matched: any[], ot: any[], total: number) {
    const issued = new Date(Date.UTC(year, month - 1, 1))
    const due = new Date(Date.UTC(year, month - 1, 10))
    const data = (invoice_no: string) => ({
      invoice_no, child_id: child.id,
      centre_id: child.centre_id,
      period_month: month, period_year: year, issued_on: issued, due_on: due,
      subtotal: total, total, status: 'UNPAID' as const, created_by: userId,
      items: { create: matched.map((p) => ({
        fee_plan_id: p.id, label: `${p.name} — ${MONTHS[month - 1]} ${year}`, amount: p.amount,
      })) },
    })
    const dropCounter = (e: any) => { if (e?.code === 'P2002') issued_.delete(child.centre_id); throw e }

    // No overtime: a single write, as invoices have always been made.
    if (!ot.length) {
      return withNumberRetry(async () =>
        prisma.invoice.create({ data: data(await issueInvoiceNo(child.centre_id)) }).catch(dropCounter))
    }

    // With overtime: the invoice, its overtime lines and the link from each charge to its
    // line are written together or not at all. The link is claimed only while still empty,
    // so a charge billed by someone else in the meantime stops this invoice rather than
    // appearing on two.
    const db = allCentres('the child, their plans and overtime charges were read through the branch-scoped client above')
    return withNumberRetry(async () => {
      const invoice_no = await issueInvoiceNo(child.centre_id)
      return db.$transaction(async (tx) => {
        const inv = await tx.invoice.create({ data: data(invoice_no) })
        for (const c of ot) {
          const item = await tx.invoiceItem.create({
            data: { invoice_id: inv.id, label: invoiceLabel(c), amount: c.amount },
          })
          const linked = await tx.overtimeCharge.updateMany({
            where: { id: c.id, status: 'CHARGED', invoice_item_id: null },
            data: { invoice_item_id: item.id },
          })
          if (!linked.count)
            throw createError({ statusCode: 409, message: `An overtime charge for ${child.full_name} changed while invoices were being created. Preview again.` })
        }
        return inv
      }).catch(dropCounter)
    })
  }
  return preview
}
