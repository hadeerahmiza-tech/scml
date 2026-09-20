import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { childId, reason } = await readBody(event)
  const date = today()
  const att = await prisma.attendance.upsert({
    where: { child_id_date: { child_id: Number(childId), date } },
    update: { absent_reason: reason || 'unknown', check_in_at: null, check_in_method: null },
    create: { child_id: Number(childId), date, absent_reason: reason || 'unknown' },
  })
  const child = await prisma.child.findUnique({ where: { id: Number(childId) } })
  await record(event, { action: 'ABSENCE_MARKED', entity: 'Attendance', entityId: att.id, entityLabel: child?.full_name, after: { reason } })
  return att
})
