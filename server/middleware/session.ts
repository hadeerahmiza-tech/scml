import { readActor } from '../utils/auth'
import { rawPrisma } from '../utils/prisma.unscoped'

/**
 * A signed-in session is only as good as the account behind it right now.
 *
 * The session token carries the role and is trusted for 12 hours, so without this a
 * suspended or removed account kept working until it expired, and someone whose role
 * changed kept the old one. Each API request re-reads the account (one small query) and
 * ends the session the moment it is suspended, removed, or given a different role.
 */
const OPEN = new Set(['/api/auth/login', '/api/auth/logout', '/api/public/settings', '/api/centres-public'])

/**
 * What a card sign-in (actor.kiosk) may reach: Check-in and what its screen calls. A
 * teacher card at the door must not open the rest of the staff app, which needs the
 * password.
 */
const KIOSK_ONLY = [
  /^\/api\/auth\/(me|logout|language|card-login)$/,
  /^\/api\/kiosk\//,
  /^\/api\/files\//,
  /^\/api\/public\//,
  /^\/api\/staff\/(board|classrooms|cards|checkin|checkout|temperature|pickups|absent|reentry-policy|reenter|fever-decision|no-temp)$/,
]

export default defineEventHandler(async (event) => {
  const path = event.path?.split('?')[0] || ''
  if (!path.startsWith('/api/') || OPEN.has(path)) return
  const actor = readActor(event)
  if (!actor) return

  const u = await rawPrisma.user.findUnique({
    where: { id: actor.id }, select: { status: true, role: true, deleted_at: true },
  })
  if (!u || u.deleted_at || u.status !== 'ACTIVE' || u.role !== actor.role) {
    deleteCookie(event, 'sc_token', { path: '/' })
    throw createError({ statusCode: 401, message: 'Your session has ended. Please sign in again.' })
  }
  if (actor.kiosk && !KIOSK_ONLY.some((r) => r.test(path)))
    throw createError({ statusCode: 403, message: 'Sign in with your password to open this.' })
})
