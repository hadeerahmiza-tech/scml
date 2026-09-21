import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Registers a reader. The key is shown once — Vercel deploys can't retrieve it again. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { name, location } = await readBody(event)
  if (!name?.trim()) throw createError({ statusCode: 400, message: 'Give the device a name, e.g. "Pintu Depan".' })

  const key = randomBytes(24).toString('base64url')
  const device = await prisma.device.create({
    data: { name: name.trim(), location: location || null, api_key_hash: bcrypt.hashSync(key, 10) },
  })
  await record(event, {
    action: 'DEVICE_CREATED', severity: 'WARNING', entity: 'Device',
    entityId: device.id, entityLabel: device.name,
  })
  return { ok: true, id: device.id, key }
})
