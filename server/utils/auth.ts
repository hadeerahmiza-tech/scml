import jwt from 'jsonwebtoken'
import type { H3Event } from 'h3'

export type Actor = { id: number; role: string; full_name: string; email: string }

export function signToken(user: Actor) {
  const secret = useRuntimeConfig().jwtSecret
  return jwt.sign(user, secret, { expiresIn: '12h' })
}

export function readActor(event: H3Event): Actor | null {
  const token = getCookie(event, 'sc_token')
  if (!token) return null
  try {
    return jwt.verify(token, useRuntimeConfig().jwtSecret) as Actor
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
