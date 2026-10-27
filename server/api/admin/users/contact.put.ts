import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'
import { resolveScope, assertManageableUser } from '~~/server/utils/centre'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Admin only — edit a person's name/email/phone/nickname. Everything else about them (their
 *  children, classrooms taught, invoices, notes) hangs off their user_id, which never changes,
 *  so it stays attached automatically — only these fields need updating here. */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })
  await assertManageableUser(await resolveScope(event), actor, id)
  if (!b.full_name?.trim()) throw createError({ statusCode: 400, message: 'Name cannot be empty.' })
  const email = String(b.email || '').trim().toLowerCase()
  if (!EMAIL_RE.test(email)) throw createError({ statusCode: 400, message: 'Enter a valid email address.' })

  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })

  if (email !== user.email) {
    const clash = await prisma.user.findUnique({ where: { email } })
    if (clash) throw createError({ statusCode: 400, message: 'Another account already uses that email.' })
  }

  const before = { full_name: user.full_name, email: user.email, phone: user.phone, nickname: user.nickname }
  const after = await prisma.user.update({
    where: { id },
    data: {
      full_name: b.full_name.trim(), email, phone: b.phone?.trim() || null,
      nickname: b.nickname?.trim() || null,
    },
  })

  const d = diff(before, { full_name: after.full_name, email: after.email, phone: after.phone, nickname: after.nickname })
  if (Object.keys(d.after).length) {
    await record(event, {
      action: 'USER_CONTACT_UPDATED', entity: 'User', entityId: id,
      entityLabel: after.full_name, before: d.before, after: d.after,
    })
  }

  return { ok: true }
})
