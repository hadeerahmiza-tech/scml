import { requireStaff } from '~~/server/utils/auth'
import { recordTemperature } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { attendanceId, celsius, context } = await readBody(event)
  const res = await recordTemperature({
    attendanceId: Number(attendanceId), celsius: Number(celsius),
    method: 'MANUAL', context, userId: actor.id,
  })
  if (res.is_fever) await record(event, {
    action: 'FEVER_RECORDED', severity: 'WARNING', entity: 'Attendance',
    entityId: Number(attendanceId), after: { celsius: res.celsius },
  })
  return res
})
