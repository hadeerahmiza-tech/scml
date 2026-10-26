import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'

/** Ids of the children who checked in on a day, so a form only offers those. */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const q = getQuery(event)
  const date = q.date ? new Date(String(q.date)) : today()
  if (Number.isNaN(date.getTime())) throw createError({ statusCode: 400, message: 'That date could not be read.' })
  const rows = await prisma.attendance.findMany({
    where: {
      date, check_in_at: { not: null },
      ...(q.classroomId ? { child: { classroom_id: Number(q.classroomId) } } : {}),
    },
    select: { child_id: true },
  })
  return rows.map((r) => r.child_id)
})
