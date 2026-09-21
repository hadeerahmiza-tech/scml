import { requireStaff } from '~~/server/utils/auth'
import { handleScan, recordTemperature } from '~~/server/services/attendance'
import { recordStaffTemperature } from '~~/server/services/staffWellness'
import { prisma } from '~~/server/utils/prisma'

/** Path C — simulator. Development only; every row it writes is tagged SIMULATED. */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  if (!useRuntimeConfig().public.deviceSimulator)
    throw createError({ statusCode: 403, message: 'The device simulator is switched off.' })

  const body = await readBody(event)
  const { action, uid, childId, celsius, attendanceId, checkId } = body
  const device = await prisma.device.findFirst({ where: { is_active: true } })

  if (action === 'scan') {
    const res = await handleScan({ uid, childId, method: 'SIMULATED', deviceId: device?.id ?? null })
    await prisma.deviceEvent.create({ data: { device_id: device?.id ?? null, kind: 'SIMULATED', uid: uid || null, result: res.result } })
    return res
  }
  if (action === 'temperature') {
    if (checkId) return recordStaffTemperature({ checkId: Number(checkId), celsius: Number(celsius), method: 'SENSOR' })
    return recordTemperature({ attendanceId, uid, celsius: Number(celsius), method: 'SENSOR', deviceId: device?.id ?? null })
  }
  if (action === 'heartbeat') {
    if (device) await prisma.device.update({ where: { id: device.id }, data: { last_seen_at: celsius === 'offline' ? new Date(0) : new Date() } })
    return { ok: true }
  }
  throw createError({ statusCode: 400, message: 'Unknown simulator action.' })
})
