/**
 * Where a signed-in person lands. Shared because this used to exist twice — in the route
 * middleware and again in useAuth — and the two had already drifted: one sent a teacher
 * to /admin, the other to /teacher.
 */
/**
 * Where to go after signing in, when the sign-in was asked for by a page (the kiosk
 * tablet whose session ran out goes back to Check-in). Only a path on this site.
 */
export function safeNext(next: unknown): string | null {
  const s = typeof next === 'string' ? next : ''
  if (!s.startsWith('/') || s.startsWith('//') || s.startsWith('/\\') || s.startsWith('/login')) return null
  return s
}

export function homeFor(user: { role?: string } | null | undefined) {
  if (user?.role === 'PARENT') return '/parent'
  if (user?.role === 'TEACHER') return '/teacher'
  return '/admin'
}
