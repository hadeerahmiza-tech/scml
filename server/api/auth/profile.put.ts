import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'

/** Everyone may edit their own name and phone. Email and role are an admin's job. */
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  const b = await readBody(event)
  if (!b.full_name?.trim()) throw createError({ statusCode: 400, message: 'Your name cannot be empty.' })

  const before = await prisma.user.findUnique({ where: { id: actor.id } })
  const after = await prisma.user.update({
    where: { id: actor.id },
    data: { full_name: b.full_name.trim(), phone: b.phone?.trim() || null },
  })
  const d = diff(
    { full_name: before?.full_name, phone: before?.phone },
    { full_name: after.full_name, phone: after.phone },
  )
  if (Object.keys(d.after).length) {
    await record(event, {
      action: 'PROFILE_UPDATED', entity: 'User', entityId: actor.id,
      entityLabel: after.full_name, before: d.before, after: d.after,
    })
  }
  return { ok: true }
})
