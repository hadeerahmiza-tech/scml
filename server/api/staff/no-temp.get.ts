import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'
import { childTopName } from '~~/utils/name'

/**
 * Children who checked in on a day without a temperature being taken. Activities, the
 * care log and progress flag them, so the teacher can take the reading there — typed in,
 * or by the child tapping their card at the reader.
 */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const q = getQuery(event)
  const date = q.date ? new Date(String(q.date)) : today()
  if (Number.isNaN(date.getTime())) throw createError({ statusCode: 400, message: 'That date could not be read.' })
  const rows = await prisma.attendance.findMany({
    where: {
      date, check_in_at: { not: null }, absent_reason: null, temperatures: { none: {} },
      ...(q.classroomId ? { child: { classroom_id: Number(q.classroomId) } } : {}),
    },
    select: { id: true, child: { select: { id: true, full_name: true, nickname: true, classroom: { select: { name: true } } } } },
    orderBy: { child: { full_name: 'asc' } },
  })
  return rows.map((r) => ({
    child_id: r.child.id, attendance_id: r.id, name: childTopName(r.child), classroom: r.child.classroom?.name ?? null,
  }))
})
