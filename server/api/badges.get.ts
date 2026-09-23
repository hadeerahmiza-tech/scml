import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myClassroomIds } from '~~/server/utils/scope'
import { today } from '~~/server/services/attendance'

/** Counts behind the red dots — only things that need a person to act. */
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) return {}

  if (actor.role === 'PARENT') {
    const gs = await prisma.childGuardian.findMany({ where: { user_id: actor.id }, select: { child_id: true } })
    const ids = gs.map((g) => g.child_id)
    const [incidents, invoices, news] = await Promise.all([
      prisma.incidentParty.count({ where: { child_id: { in: ids }, acknowledged_at: null, incident: { deleted_at: null } } }),
      prisma.invoice.count({ where: { child_id: { in: ids }, status: { in: ['UNPAID', 'OVERDUE', 'PARTIAL'] } } }),
      prisma.announcement.count({
        where: { deleted_at: null, status: 'PUBLISHED', reads: { none: { user_id: actor.id } } },
      }),
    ])
    return { incidents, payments: invoices, news }
  }

  const mine = await myClassroomIds(actor)
  const memoWhere: any = { status: 'NEW' }
  if (mine) memoWhere.child = { classroom_id: { in: mine } }

  const [memos, incidents, approvals, payments, announcements, needTemp] = await Promise.all([
    prisma.parentMemo.count({ where: memoWhere }),
    // an incident nobody has acknowledged yet
    prisma.incident.count({ where: { deleted_at: null, parties: { some: { acknowledged_at: null } } } }),
    actor.role === 'ADMIN' ? prisma.child.count({ where: { status: 'PENDING', deleted_at: null } }) : 0,
    actor.role === 'ADMIN' ? prisma.payment.count({ where: { status: 'PENDING' } }) : 0,
    actor.role === 'ADMIN' ? prisma.announcement.count({ where: { status: 'PENDING', deleted_at: null } }) : 0,
    prisma.attendance.count({ where: { date: today(), check_in_at: { not: null }, check_out_at: null, temperatures: { none: {} } } }),
  ])
  return { memos, incidents, approvals, payments, announcements, needTemp }
})
