import { requireDevice } from '~~/server/utils/deviceAuth'
import { recordTemperature } from '~~/server/services/attendance'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  const device = await requireDevice(event)
  const { attendance_id, uid, celsius } = await readBody(event)
  const res = await recordTemperature({
    attendanceId: attendance_id ? Number(attendance_id) : undefined,
    uid, celsius: Number(celsius), method: 'SENSOR', deviceId: device.id,
  })
  await prisma.deviceEvent.create({
    data: { device_id: device.id, kind: 'TEMPERATURE', uid: uid || null, result: res.result, payload: { celsius } },
  })
  return res
})
