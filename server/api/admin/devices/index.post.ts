import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, singleCentre, assertInScope } from '~~/server/utils/centre'

/** Registers a reader. The key is shown once — Vercel deploys can't retrieve it again. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { name, location, centre_id } = await readBody(event)
  if (!name?.trim()) throw createError({ statusCode: 400, message: 'Give the device a name, e.g. "Pintu Depan".' })

  const scope = await resolveScope(event)
  const centreId = centre_id ? Number(centre_id) : singleCentre(scope)
  if (!centreId) throw createError({ statusCode: 400, message: 'Choose which branch this device is installed at.' })
  assertInScope(scope, centreId)

  const key = randomBytes(24).toString('base64url')
  const device = await prisma.device.create({
    data: {
      name: name.trim(), location: location || null,
      api_key_hash: bcrypt.hashSync(key, 10), centre_id: centreId,
    },
  })
  await record(event, {
    action: 'DEVICE_CREATED', severity: 'WARNING', entity: 'Device',
    entityId: device.id, entityLabel: device.name,
  })
  return { ok: true, id: device.id, key }
})
