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

export const requireAdmin = (e: H3Event) => requireRole(e, ['ADMIN'])
export const requireStaff = (e: H3Event) => requireRole(e, ['ADMIN', 'TEACHER'])
