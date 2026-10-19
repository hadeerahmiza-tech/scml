import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { childId, reason } = await readBody(event)
  const date = today()
  // Read the child first: the absence belongs to their branch.
  const child = await prisma.child.findUnique({ where: { id: Number(childId) } })
  if (!child) throw createError({ statusCode: 404, message: 'That child was not found.' })
  const att = await prisma.attendance.upsert({
    where: { child_id_date: { child_id: child.id, date } },
    update: { absent_reason: reason || 'unknown', check_in_at: null, check_in_method: null },
    create: { child_id: child.id, centre_id: child.centre_id, date, absent_reason: reason || 'unknown' },
  })
  await record(event, { action: 'ABSENCE_MARKED', entity: 'Attendance', entityId: att.id, entityLabel: child?.full_name, after: { reason } })
  return att
})
