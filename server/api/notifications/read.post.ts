import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  const { id } = await readBody(event) || {}
  await prisma.notification.updateMany({
    where: { user_id: actor.id, ...(id ? { id: Number(id) } : { read_at: null }) },
    data: { read_at: new Date() },
  })
  return { ok: true }
})
