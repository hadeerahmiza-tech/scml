import bcrypt from 'bcryptjs'
import type { H3Event } from 'h3'
import { prisma } from './prisma'

/** Device keys are stored hashed and shown once. */
export async function requireDevice(event: H3Event) {
  const key = getRequestHeader(event, 'x-device-key')
  if (!key) throw createError({ statusCode: 401, message: 'Missing X-Device-Key.' })
  const devices = await prisma.device.findMany({ where: { is_active: true } })
  for (const d of devices) {
    if (await bcrypt.compare(key, d.api_key_hash)) return d
  }
  throw createError({ statusCode: 401, message: 'Device key not recognised.' })
}
