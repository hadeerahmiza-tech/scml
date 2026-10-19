/**
 * Where a signed-in person lands. Shared because this used to exist twice — in the route
 * middleware and again in useAuth — and the two had already drifted: one sent a teacher
 * to /admin, the other to /teacher.
 */
export function homeFor(user: { role?: string } | null | undefined) {
  if (user?.role === 'PARENT') return '/parent'
  if (user?.role === 'TEACHER') return '/teacher'
  return '/admin'
}
