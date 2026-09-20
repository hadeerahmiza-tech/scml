import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  const { language } = await readBody(event)
  if (!['en', 'ms'].includes(language))
    throw createError({ statusCode: 400, message: 'Unknown language.' })

  setCookie(event, 'sc_lang', language, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', path: '/' })
  if (actor) await prisma.user.update({ where: { id: actor.id }, data: { language } })
  return { ok: true }
})
