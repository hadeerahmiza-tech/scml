import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id, active } = await readBody(event)
  await prisma.greetingMessage.update({ where: { id: Number(id) }, data: { active: !!active } })
  return { ok: true }
})
