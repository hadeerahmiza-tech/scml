import { requireStaff } from '~~/server/utils/auth'
import { recordTemperature } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { attendanceId, celsius, context, outOfRangeOk } = await readBody(event)
  // Through the scoped client, so a check-in at another branch is simply not found.
  const att = await prisma.attendance.findUnique({ where: { id: Number(attendanceId) } })
  if (!att) throw createError({ statusCode: 404, message: 'That check-in was not found.' })
  const res = await recordTemperature({
    attendanceId: Number(attendanceId), celsius: Number(celsius),
    method: 'MANUAL', context, userId: actor.id, allowOutOfRange: !!outOfRangeOk,
  })
  if (res.is_fever) await record(event, {
    action: 'FEVER_RECORDED', severity: 'WARNING', entity: 'Attendance',
    entityId: Number(attendanceId), after: { celsius: res.celsius },
  })
  return res
})
