import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'

/** Below this, `at` and `created_at` differ only because saving took a moment. */
const LATE_AFTER_MS = 5 * 60 * 1000

export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildren(actor.id)
  const date = getQuery(event).date ? new Date(String(getQuery(event).date)) : undefined
  const logs = await prisma.careLog.findMany({
    where: { child_id: { in: kids.map((k) => k!.id) }, deleted_at: null, ...(date ? { date } : {}) },
    orderBy: { at: 'desc' }, take: 200, include: { child: true },
  })
  return logs.map((l) => ({
    id: l.id, type: l.type, at: l.at, date: l.date, meal_slot: l.meal_slot,
    intake: l.intake, detail: l.detail, child_id: l.child_id,
    child: l.child.nickname || l.child.full_name,
    // Staff can record something hours later, so say when an entry was filed after the
    // fact rather than letting a parent read it as having happened at saving time.
    logged_late: l.created_at.getTime() - l.at.getTime() > LATE_AFTER_MS,
  }))
})
