import { readActor, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myClassroomIds, myChildren, incidentsOfRooms } from '~~/server/utils/scope'
import { today } from '~~/server/services/attendance'
import { resolveScope, centreWhere, announcementWhere } from '~~/server/utils/centre'
import { approvableWhere, parentAnnouncementWhere } from '~~/server/services/announcements'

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
      // The same newsletters the parent's news list shows, unread.
      prisma.announcement.count({
        where: { deleted_at: null, ...parentAnnouncementWhere((await myChildren(actor.id)) as any[]), reads: { none: { user_id: actor.id } } },
      }),
    ])
    return { incidents, payments: invoices, news }
  }

  const mine = await myClassroomIds(actor)
  const scope = await resolveScope(event)

  /**
   * ParentMemo and Payment carry no centre_id, so these two counts are the only ones here
   * the client cannot narrow — left alone, an admin's red dot counts the other branch's
   * work as well as their own, and clicking through then shows fewer rows than the badge
   * promised. Both assert the branch through the scoped row they hang off.
   */
  const memoWhere: any = { status: 'NEW', child: { ...centreWhere(scope) } }
  if (mine) memoWhere.child.classroom_id = { in: mine }

  const [memos, incidents, registrations, transfers, payments, announcements, needTemp, overtime] = await Promise.all([
    prisma.parentMemo.count({ where: memoWhere }),
    // an incident nobody has acknowledged yet — for a teacher, only ones about their classes
    prisma.incident.count({ where: { deleted_at: null, parties: { some: { acknowledged_at: null } }, ...incidentsOfRooms(mine, actor.id) } }),
    isAdmin(actor) ? prisma.child.count({ where: { status: 'PENDING', deleted_at: null } }) : 0,
    // A branch move waits on a super admin, so only theirs counts it.
    actor.role === 'SUPER_ADMIN' ? prisma.transferRequest.count({ where: { status: 'PENDING' } }) : 0,
    isAdmin(actor) ? prisma.payment.count({ where: { status: 'PENDING', invoice: { ...centreWhere(scope) } } }) : 0,
    // Only what this admin can actually approve, or the dot never clears.
    isAdmin(actor) ? prisma.announcement.count({ where: { status: 'PENDING', deleted_at: null, ...approvableWhere(scope) } }) : 0,
    prisma.attendance.count({ where: { date: today(), check_in_at: { not: null }, check_out_at: null, temperatures: { none: {} } } }),
    // Late pickups waiting to be charged or waived (scoped to the admin's branches).
    isAdmin(actor) ? prisma.overtimeCharge.count({ where: { status: 'PENDING' } }) : 0,
  ])
  return { memos, incidents, approvals: registrations + transfers, payments, announcements, needTemp, overtime }
})
