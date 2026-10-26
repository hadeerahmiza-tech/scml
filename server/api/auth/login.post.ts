import bcrypt from 'bcryptjs'
import { prisma } from '~~/server/utils/prisma'
import { signToken } from '~~/server/utils/auth'
import { record } from '~~/server/utils/audit'
import { brandFor } from '~~/server/utils/brand'

export default defineEventHandler(async (event) => {
  const { email, password } = await readBody(event)
  const generic = 'Email or password is incorrect.'
  const user = await prisma.user.findUnique({ where: { email: String(email || '').toLowerCase() } })

  if (!user || !user.password_hash || !(await bcrypt.compare(String(password || ''), user.password_hash))) {
    await record(event, {
      action: 'LOGIN_FAILED', severity: 'WARNING', entity: 'User',
      entityId: user?.id, entityLabel: String(email),
      actorOverride: { name: String(email || 'unknown'), role: 'ANONYMOUS' },
    })
    throw createError({ statusCode: 401, message: generic })
  }
  if (user.status === 'PENDING')
    throw createError({ statusCode: 403, message: 'Your account is waiting for admin approval.' })
  if (user.status === 'SUSPENDED' || user.status === 'REJECTED')
    throw createError({ statusCode: 403, message: 'This account is not active. Please contact the centre.' })

  const actor = { id: user.id, role: user.role, full_name: user.full_name, email: user.email, must_change_pw: user.must_change_pw }
  // Parenthood is a guardianship, not a role, so a teacher with a child here may
  // open the parent area. Sent with the session so the router agrees with /auth/me.
  const guardianships = await prisma.childGuardian.count({ where: { user_id: user.id } })
  setCookie(event, 'sc_token', signToken(actor), {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 12,
  })
  await prisma.user.update({ where: { id: user.id }, data: { last_login_at: new Date() } })
  // Carry the saved language back so the browser can apply it straight away.
  if (user.language) setCookie(event, 'sc_lang', user.language, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', path: '/' })
  await record(event, {
    action: 'LOGIN_SUCCESS', severity: 'INFO', entity: 'User',
    entityId: user.id, entityLabel: user.full_name,
    actorOverride: { name: user.full_name, role: user.role },
  })
  return { user: { ...actor, language: user.language, has_children: guardianships > 0, brand: await brandFor(actor) } }
})
