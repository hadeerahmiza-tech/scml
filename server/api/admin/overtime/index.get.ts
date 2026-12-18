import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

const STATUSES = ['PENDING', 'CHARGED', 'WAIVED'] as const

/** Late pickups at the admin's branches — waiting for a decision first, newest first. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const q = getQuery(event)
  const status = STATUSES.includes(q.status as any) ? (q.status as (typeof STATUSES)[number]) : undefined

  // Scoped: only the branches this admin covers.
  const rows = await prisma.overtimeCharge.findMany({
    where: status ? { status } : {},
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
    take: 300,
    include: {
      child: { select: { full_name: true, nickname: true, classroom: { select: { name: true } } } },
      attendance: { select: { picked_up_by: true } },
      centre: { select: { name: true } },
      invoice_item: { select: { invoice: { select: { invoice_no: true, status: true } } } },
    },
  })
  // Who decided. These ids came off rows already confined to the admin's branches.
  const deciderIds = [...new Set(rows.map((r) => r.decided_by).filter(Boolean))] as number[]
  const deciders = new Map(
    (await prisma.user.findMany({ where: { id: { in: deciderIds } }, select: { id: true, full_name: true } }))
      .map((u) => [u.id, u.full_name]),
  )

  return rows.map((r) => ({
    id: r.id, status: r.status, date: r.date,
    child: r.child.full_name, child_nickname: r.child.nickname, classroom: r.child.classroom?.name ?? null,
    centre: r.centre.name, centre_id: r.centre_id,
    closing_time: r.closing_time, checked_out_at: r.checked_out_at, minutes_late: r.minutes_late,
    picked_up_by: r.attendance.picked_up_by,
    amount: Number(r.amount), note: r.note,
    decided_by: r.decided_by ? deciders.get(r.decided_by) ?? null : null, decided_at: r.decided_at,
    invoice_no: r.invoice_item?.invoice.invoice_no ?? null,
    invoice_status: r.invoice_item?.invoice.status ?? null,
  }))
})
