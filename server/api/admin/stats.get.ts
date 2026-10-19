import { requireAdmin, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'
import { resolveScope, centreWhere } from '~~/server/utils/centre'

/**
 * The admin overview: centre-wide totals, every classroom's fill rate, and the finance
 * summary. Admin only — a teacher has their own dashboard at /api/staff/my-dashboard,
 * scoped to their rooms. This used to accept any staff member, which let a teacher who
 * opened /admin read the whole centre, including a pending-payments count that the
 * badge endpoint deliberately withholds from teachers.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const date = today()
  // The two group-level models below carry no centre_id, so their branch is asserted
  // through the child or invoice they belong to. Staff and parent head counts stay
  // group-wide: a person belongs to the group, not to one branch.
  const scope = await resolveScope(event)

  const [children, staff, parents, rooms, atts, memos, pendingPay, invoices] = await Promise.all([
    prisma.child.findMany({ where: { deleted_at: null, status: 'ACTIVE' }, include: { classroom: true } }),
    prisma.user.count({ where: { role: { in: ['ADMIN', 'TEACHER'] }, deleted_at: null } }),
    prisma.user.count({ where: { role: 'PARENT', deleted_at: null } }),
    prisma.classroom.findMany({ include: { _count: { select: { children: true } } } }),
    prisma.attendance.findMany({ where: { date }, include: { temperatures: true } }),
    prisma.parentMemo.count({ where: { status: 'NEW', child: { ...centreWhere(scope) } } }),
    prisma.payment.count({ where: { status: 'PENDING', invoice: { ...centreWhere(scope) } } }),
    prisma.invoice.findMany({ select: { total: true, paid_amount: true, status: true } }),
  ])

  // 14-day attendance trend
  const from = new Date(date); from.setUTCDate(from.getUTCDate() - 13)
  const recent = await prisma.attendance.findMany({
    where: { date: { gte: from, lte: date } }, select: { date: true, check_in_at: true },
  })
  const byDay = new Map<string, number>()
  for (let i = 0; i < 14; i++) {
    const d = new Date(from); d.setUTCDate(from.getUTCDate() + i)
    byDay.set(d.toISOString().slice(0, 10), 0)
  }
  recent.forEach((a) => {
    if (!a.check_in_at) return
    const k = a.date.toISOString().slice(0, 10)
    if (byDay.has(k)) byDay.set(k, byDay.get(k)! + 1)
  })

  const present = atts.filter((a) => a.check_in_at && !a.check_out_at).length
  const out = atts.filter((a) => a.check_out_at).length
  const absent = atts.filter((a) => a.absent_reason).length
  const needTemp = atts.filter((a) => a.check_in_at && !a.check_out_at && !a.temperatures.length).length
  const fever = atts.filter((a) => a.temperatures.some((t) => t.is_fever)).length

  // age spread, for the admin overview
  const bands = { '0-1': 0, '1-2': 0, '2-3': 0, '3-4': 0, '4+': 0 } as Record<string, number>
  children.forEach((c) => {
    const yrs = (Date.now() - +c.dob) / (365.25 * 24 * 3600 * 1000)
    bands[yrs < 1 ? '0-1' : yrs < 2 ? '1-2' : yrs < 3 ? '2-3' : yrs < 4 ? '3-4' : '4+']++
  })

  return {
    headline: {
      children: children.length, staff, parents, classrooms: rooms.length,
      present, out, absent, needTemp, fever,
      notArrived: children.length - present - out - absent,
      newMemos: memos, pendingPayments: pendingPay,
    },
    finance: isAdmin(actor) ? {
      billed: invoices.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + Number(i.total), 0),
      collected: invoices.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + Number(i.paid_amount), 0),
      outstanding: invoices.filter((i) => !['PAID', 'CANCELLED'].includes(i.status))
        .reduce((s, i) => s + (Number(i.total) - Number(i.paid_amount)), 0),
    } : null,
    classrooms: rooms.map((r) => ({
      id: r.id, name: r.name, program: r.program, capacity: r.capacity,
      enrolled: r._count.children,
      fill: r.capacity ? Math.round((r._count.children / r.capacity) * 100) : 0,
    })),
    trend: [...byDay.entries()].map(([d, n]) => ({ date: d, count: n })),
    ageBands: Object.entries(bands).map(([band, count]) => ({ band, count })),
  }
})
