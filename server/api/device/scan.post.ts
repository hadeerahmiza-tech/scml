import { requireDevice } from '~~/server/utils/deviceAuth'
import { handleScan } from '~~/server/services/attendance'
import { prisma } from '~~/server/utils/prisma'

/** Path A — the Arduino. Same service as the manual path. */
export default defineEventHandler(async (event) => {
  const device = await requireDevice(event)
  const { uid } = await readBody(event)
  const res = await handleScan({ uid: String(uid || ''), method: 'NFC', deviceId: device.id })
  await prisma.deviceEvent.create({
    data: { device_id: device.id, kind: 'SCAN', uid: String(uid || ''), result: res.result, payload: { uid } },
  })
  return res
})
