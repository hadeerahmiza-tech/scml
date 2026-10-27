import jwt from 'jsonwebtoken'
import { randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'

/**
 * A one-off starting password, shown once to the admin who set it. Never a fixed
 * default: a fixed one is public the moment it is in the code, and an account sitting
 * on it belongs to whoever knows the email first.
 */
export function startingPassword() {
  return randomBytes(8).toString('base64url')
}

export type Actor = { id: number; role: string; full_name: string; email: string }

/**
 * The key sessions are signed with. A placeholder in production would let anyone who
 * has read this repository sign themselves in as anyone, so production refuses to run
 * on one — loudly, on the first request — rather than quietly accepting it.
 */
const PLACEHOLDERS = new Set(['', 'dev-secret', 'change-me'])
function jwtSecret() {
  const secret = String(useRuntimeConfig().jwtSecret || '')
  if (process.env.NODE_ENV === 'production' && PLACEHOLDERS.has(secret))
    throw new Error('JWT_SECRET is not set. Set it to a long random value (see DEPLOY.md) and redeploy.')
  return secret
}

export function signToken(user: Actor) {
  return jwt.sign(user, jwtSecret(), { expiresIn: '12h' })
}

export function readActor(event: H3Event): Actor | null {
  const token = getCookie(event, 'sc_token')
  if (!token) return null
  try {
    return jwt.verify(token, jwtSecret()) as Actor
  } catch {
    return null
  }
}

/** Throws 401 if not signed in, 403 if the role is not allowed. */
export function requireRole(event: H3Event, roles: string[]) {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Please sign in to continue.' })
  if (!roles.includes(actor.role))
    throw createError({ statusCode: 403, message: 'You do not have access to this.' })
  return actor
}

/**
 * A super admin is an admin everywhere, so it belongs in both of these. Without it here
 * every one of the ~130 admin endpoints would answer 403 to the person who owns the
 * group. What a super admin additionally gets is reach across branches, which comes from
 * their branch scope rather than from a separate gate.
 */
export const requireAdmin = (e: H3Event) => requireRole(e, ['SUPER_ADMIN', 'ADMIN'])
export const requireStaff = (e: H3Event) => requireRole(e, ['SUPER_ADMIN', 'ADMIN', 'TEACHER'])

/** Group-wide acts only: branches, promoting a super admin, erasing billed records. */
export const requireSuperAdmin = (e: H3Event) => requireRole(e, ['SUPER_ADMIN'])

export const isSuperAdmin = (actor: { role: string }) => actor.role === 'SUPER_ADMIN'

/**
 * True for both tiers of admin — use this rather than comparing a role to 'ADMIN'.
 * A bare `role === 'ADMIN'` silently excludes the group owner, which is how a super
 * admin ends up unable to see a phone number or export a report.
 */
export const isAdmin = (actor: { role: string }) =>
  actor.role === 'ADMIN' || actor.role === 'SUPER_ADMIN'
