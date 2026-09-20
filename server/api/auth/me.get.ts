import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  // Read the flag live, so changing the password clears the prompt without re-login.
  const u = await prisma.user.findUnique({
    where: { id: actor.id }, select: { must_change_pw: true, language: true },
  })
  return { ...actor, must_change_pw: u?.must_change_pw ?? false, language: u?.language ?? null }
})
