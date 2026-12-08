import { requireStaff } from '~~/server/utils/auth'
import { handleScan, recordTemperature } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'
import { prisma } from '~~/server/utils/prisma'

/** Path B — manual. Always available: no device, no simulator flag, no admin role needed. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { childId, celsius } = await readBody(event)
  if (!childId) throw createError({ statusCode: 400, message: 'Choose a child first.' })
  // Checked before the child is checked in: a mistyped reading (50 for 35.0) must stop the
  // check-in, not leave the child "in" with no temperature and an error on screen.
  if (celsius != null && celsius !== '' && !(Number(celsius) >= 34 && Number(celsius) <= 42))
    throw createError({ statusCode: 400, message: 'Temperature must be between 34.0 and 42.0 °C.' })

  const res: any = await handleScan({ childId: Number(childId), method: 'MANUAL', userId: actor.id })
  let temp = null
  if (res.result === 'NEED_TEMP' && celsius != null && celsius !== '') {
    temp = await recordTemperature({
      attendanceId: res.attendance_id, celsius: Number(celsius), method: 'MANUAL', userId: actor.id,
    })
  }
  const child = await prisma.child.findUnique({ where: { id: Number(childId) } })
  // A child already in is not checked out from here: that waits for staff to record who
  // is collecting them (checkout.post), so this only raises the request.
  await record(event, {
    action: res.result === 'PENDING_PICKUP' ? 'PICKUP_REQUESTED' : 'MANUAL_CHECK_IN',
    entity: 'Attendance', entityId: res.attendance_id, entityLabel: child?.full_name,
    after: { method: 'MANUAL', celsius: temp?.celsius ?? null, fever: temp?.is_fever ?? false },
  })
  return { ...res, temperature: temp }
})
