import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
/** The kiosk greetings are shared by every branch, so a super admin manages them. */
export default defineEventHandler(async (event) => {
  requireSuperAdmin(event)
  const { id, active } = await readBody(event)
  await prisma.greetingMessage.update({ where: { id: Number(id) }, data: { active: !!active } })
  return { ok: true }
})
