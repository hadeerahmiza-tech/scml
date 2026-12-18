import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'
import { assessOvertime } from '~~/server/services/overtime'

/** Correcting a saved time always demands a reason and is always audited. */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const { attendanceId, checkInAt, checkOutAt, reason } = await readBody(event)
  if (!reason || String(reason).trim().length < 3)
    throw createError({ statusCode: 400, message: 'Give a reason for changing a recorded time.' })

  const before = await prisma.attendance.findUnique({ where: { id: Number(attendanceId) }, include: { child: true } })
  if (!before) throw createError({ statusCode: 404, message: 'That attendance record was not found.' })

  const data: any = { edited: true }
  if (checkInAt) data.check_in_at = new Date(checkInAt)
  if (checkOutAt) data.check_out_at = new Date(checkOutAt)
  const after = await prisma.attendance.update({ where: { id: before.id }, data })

  const d = diff(
    { check_in_at: before.check_in_at, check_out_at: before.check_out_at },
    { check_in_at: after.check_in_at, check_out_at: after.check_out_at },
  )
  await record(event, {
    action: 'ATTENDANCE_EDITED', severity: 'NOTICE', entity: 'Attendance',
    entityId: after.id, entityLabel: before.child.full_name,
    before: d.before, after: d.after, reason: String(reason),
  })
  // A corrected check-out time may make a pickup late, or no longer late. Only a charge
  // nobody has decided on yet follows the correction.
  if (checkOutAt) await assessOvertime(after.id)
  return after
})
