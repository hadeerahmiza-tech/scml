import bcrypt from 'bcryptjs'
import { prisma } from '~~/server/utils/prisma'
import { signToken } from '~~/server/utils/auth'
import { record } from '~~/server/utils/audit'
import { brandFor } from '~~/server/utils/brand'

export default defineEventHandler(async (event) => {
  const { email, password } = await readBody(event)
  const generic = 'Email or password is incorrect.'
  // One spelling of the address for the lookup, the lockout and the log alike, so changing
  // its case cannot reset the count.
  const login = String(email || '').trim().toLowerCase()

  // Five wrong passwords for one email locks it for 15 minutes. Counted from the audit
  // log, which already records each failure, so it holds across server instances.
  const attempts = await prisma.auditLog.count({
    where: {
      action: 'LOGIN_FAILED', entity_label: login,
      created_at: { gte: new Date(Date.now() - 15 * 60 * 1000) },
    },
  })
  if (attempts >= 5)
    throw createError({ statusCode: 429, message: 'Too many attempts. Wait 15 minutes, then try again.' })
  const user = await prisma.user.findUnique({ where: { email: login } })

  if (!user || !user.password_hash || !(await bcrypt.compare(String(password || ''), user.password_hash))) {
    await record(event, {
      action: 'LOGIN_FAILED', severity: 'WARNING', entity: 'User',
      entityId: user?.id, entityLabel: login,
      actorOverride: { name: login || 'unknown', role: 'ANONYMOUS' },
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
    // Never sent over plain http in production.
    secure: process.env.NODE_ENV === 'production',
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
