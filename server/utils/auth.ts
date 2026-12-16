import jwt from 'jsonwebtoken'
import type { H3Event } from 'h3'

/**
 * The starting password for a new or reset account: one per role, so the office can
 * tell anyone what to type the first time. Every account given one is flagged
 * must_change_pw, and change-password refuses these as a new password, so none stays
 * on it past the first sign-in.
 */
const STARTING: Record<string, string> = { ADMIN: 'Admin@123', TEACHER: 'Teacher@123', PARENT: 'Parent@123' }
export function startingPassword(role: string) {
  return STARTING[role] ?? STARTING.TEACHER
}

/**
 * `kiosk`: signed in by tapping a staff card on an approved tablet, not with a password.
 * Such a session opens Check-in and nothing else (server/middleware/session.ts).
 */
export type Actor = { id: number; role: string; full_name: string; email: string; kiosk?: boolean }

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

/**
 * A tablet an admin has approved for card sign-in (server/utils/kioskTablet.ts). Signed
 * with a key of its own, so this token can never pass for a session and back.
 */
export function signTablet(payload: object) {
  return jwt.sign({ ...payload, typ: 'tablet' }, jwtSecret() + ':tablet', { expiresIn: '400d' })
}
export function verifyTablet(token: string): any | null {
  try {
    const p: any = jwt.verify(token, jwtSecret() + ':tablet')
    return p?.typ === 'tablet' ? p : null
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
