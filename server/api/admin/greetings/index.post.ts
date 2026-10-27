import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** The kiosk greetings are shared by every branch, so a super admin manages them. */
export default defineEventHandler(async (event) => {
  const actor = requireSuperAdmin(event)
  const { text, category } = await readBody(event)
  if (!text?.trim()) throw createError({ statusCode: 400, message: 'Write the message text.' })
  if (!['GENERAL', 'MORNING', 'AFTERNOON', 'EVENING'].includes(category))
    throw createError({ statusCode: 400, message: 'Choose a time of day.' })

  const g = await prisma.greetingMessage.create({
    data: { text: text.trim(), category, created_by: actor.id },
  })
  await record(event, { action: 'GREETING_ADDED', entity: 'GreetingMessage', entityId: g.id, entityLabel: g.text })
  return { ok: true, id: g.id }
})
