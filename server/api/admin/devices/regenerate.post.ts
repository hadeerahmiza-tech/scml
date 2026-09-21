import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const key = randomBytes(24).toString('base64url')
  const device = await prisma.device.update({
    where: { id: Number(id) }, data: { api_key_hash: bcrypt.hashSync(key, 10) },
  })
  await record(event, {
    action: 'DEVICE_KEY_REGENERATED', severity: 'WARNING', entity: 'Device',
    entityId: device.id, entityLabel: device.name,
  })
  return { ok: true, key }
})
