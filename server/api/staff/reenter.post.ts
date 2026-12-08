import { requireStaff } from '~~/server/utils/auth'
import { reenterChild, recordTemperature, reentryReasonText } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'

/**
 * Let a child who was checked out earlier today back in — a clinic appointment, lunch with
 * a parent. A reason is required; a temperature on the way back in is optional.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { childId, reason, note, celsius } = await readBody(event)
  if (!childId) throw createError({ statusCode: 400, message: 'Choose a child first.' })
  // Checked before letting them in, so a mistyped reading cannot leave the return half-recorded.
  const hasTemp = celsius != null && celsius !== ''
  if (hasTemp && !(Number(celsius) >= 34 && Number(celsius) <= 42))
    throw createError({ statusCode: 400, message: 'Temperature must be between 34.0 and 42.0 °C.' })

  const res = await reenterChild({ childId: Number(childId), reason, note, method: 'MANUAL', userId: actor.id, hasTemperature: hasTemp })
  let temperature = null
  if (hasTemp) {
    temperature = await recordTemperature({
      attendanceId: res.attendance_id, celsius: Number(celsius), method: 'MANUAL', context: 'RE_ENTRY', userId: actor.id,
    })
  }
  await record(event, {
    action: 'CHILD_REENTERED', entity: 'Attendance', entityId: res.attendance_id,
    entityLabel: res.child.full_name,
    before: { checked_out_at: res.left_at },
    after: {
      returned_at: res.returned_at, reason: res.reason, reason_note: res.reason_note,
      reason_text: reentryReasonText(res.reason, res.reason_note),
      celsius: temperature?.celsius ?? null, fever: temperature?.is_fever ?? false,
    },
  })
  return { ...res, temperature }
})
