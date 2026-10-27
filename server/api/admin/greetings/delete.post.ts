import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
/** The kiosk greetings are shared by every branch, so a super admin manages them. */
export default defineEventHandler(async (event) => {
  requireSuperAdmin(event)
  const { id } = await readBody(event)
  const g = await prisma.greetingMessage.delete({ where: { id: Number(id) } }).catch(() => null)
  if (g) await record(event, { action: 'GREETING_REMOVED', entity: 'GreetingMessage', entityId: g.id, entityLabel: g.text })
  return { ok: true }
})
