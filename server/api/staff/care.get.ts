import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'
import { myClassroomIds } from '~~/server/utils/scope'

/** Below this, `at` and `created_at` differ only because saving took a moment. */
const LATE_AFTER_MS = 5 * 60 * 1000

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const q = getQuery(event)
  const date = q.date ? new Date(String(q.date)) : today()
  const where: any = { date, deleted_at: null }
  const mine = await myClassroomIds(actor)
  if (mine) where.child = { classroom_id: { in: mine } }   // a teacher never sees other classes
  if (q.classroomId) {
    // Narrow within their own classrooms — a requested room must never widen the scope.
    if (mine && !mine.includes(Number(q.classroomId)))
      throw createError({ statusCode: 403, message: 'That classroom is not one of yours.' })
    where.child = { classroom_id: Number(q.classroomId) }
  }
  if (q.childId) where.child_id = Number(q.childId)
  const logs = await prisma.careLog.findMany({
    where, orderBy: { at: 'desc' }, take: 300,
    include: { child: true },
  })
  return logs.map((l) => ({
    id: l.id, type: l.type, at: l.at, meal_slot: l.meal_slot, intake: l.intake,
    detail: l.detail, batch_id: l.batch_id,
    // No column for this: an entry typed in well after the fact has an `at` that
    // trails its `created_at`. A parent reading the day should know it was filed later.
    logged_late: l.created_at.getTime() - l.at.getTime() > LATE_AFTER_MS,
    child_id: l.child_id, child: l.child.nickname || l.child.full_name,
  }))
})
