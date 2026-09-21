import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const g = await prisma.greetingMessage.delete({ where: { id: Number(id) } }).catch(() => null)
  if (g) await record(event, { action: 'GREETING_REMOVED', entity: 'GreetingMessage', entityId: g.id, entityLabel: g.text })
  return { ok: true }
})
