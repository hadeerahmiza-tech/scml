import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { targetType, targetId } = await readBody(event)
  if (targetType === 'CHILD') {
    const c = await prisma.child.update({ where: { id: Number(targetId) }, data: { nfc_uid: null } })
    await record(event, { action: 'NFC_REMOVED', severity: 'WARNING', entity: 'Child', entityId: c.id, entityLabel: c.full_name })
  } else {
    const u = await prisma.user.update({ where: { id: Number(targetId) }, data: { nfc_uid: null } })
    await record(event, { action: 'NFC_REMOVED', severity: 'WARNING', entity: 'User', entityId: u.id, entityLabel: u.full_name })
  }
  return { ok: true }
})
