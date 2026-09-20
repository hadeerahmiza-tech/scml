import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  const rows = await prisma.notification.findMany({
    where: { user_id: actor.id }, orderBy: { id: 'desc' }, take: 30,
  })
  return { unread: rows.filter((r) => !r.read_at).length, rows }
})
