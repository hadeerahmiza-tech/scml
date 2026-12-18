import { requireStaff, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myClassroomIds, activitiesOfRooms } from '~~/server/utils/scope'

/**
 * The RPA list: those written ahead and still waiting for their activity, and those already
 * attached to one. A teacher sees their own classes'; an admin all at their branches.
 * `?status=planned` gives only the waiting ones (for "Start from an RPA plan").
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const q = getQuery(event)
  const mine = await myClassroomIds(actor)
  const onlyPlanned = q.status === 'planned'

  const waiting = mine ? { activity_id: null, classroom_id: { in: mine } } : { activity_id: null }
  const attached = { activity: { deleted_at: null, ...activitiesOfRooms(mine) } }
  const rows = await prisma.activityPlan.findMany({
    where: onlyPlanned ? waiting : { OR: [waiting, attached] },
    include: { classroom: { select: { id: true, name: true } }, activity: { select: { id: true, title: true, date: true } } },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
    take: 300,
  })
  return {
    canReview: isAdmin(actor),
    plans: rows.map((p) => ({
      id: p.id,
      activity_id: p.activity_id,
      title: p.activity?.title ?? p.title,
      date: p.activity?.date ?? p.date,
      classroom: p.classroom?.name ?? null,
      classroom_id: p.classroom_id,
      domain_ids: p.domain_ids,
      reviewed: !!p.reviewed_at,
      updated_at: p.updated_at,
    })),
  }
})
