import type { H3Event } from 'h3'
import { prisma } from './prisma'
import { requireRole } from './auth'

/** A parent may only ever touch their own children. Enforced server-side, every time. */
export async function requireParent(event: H3Event) {
  return requireRole(event, ['PARENT'])
}

export async function myChildren(userId: number) {
  const gs = await prisma.childGuardian.findMany({
    where: { user_id: userId },
    include: { child: { include: { classroom: true } } },
  })
  const seen = new Set<number>()
  return gs.map((g) => g.child).filter((c) => c && !c.deleted_at && !seen.has(c.id) && seen.add(c.id))
}

export async function assertMyChild(userId: number, childId: number) {
  const link = await prisma.childGuardian.findFirst({ where: { user_id: userId, child_id: Number(childId) } })
  if (!link) throw createError({ statusCode: 403, message: 'That is not your child.' })
  return true
}

/**
 * The classrooms a staff member may act on. An admin gets all of them; a teacher
 * gets only the ones they are assigned to. Every staff list must pass through
 * this — otherwise a teacher sees children who are not in their care.
 */
export async function myClassroomIds(actor: { id: number; role: string }) {
  // null means "no restriction" — within the branches the request can see, which the
  // Prisma client narrows separately. A super admin must be here too, or they fall
  // through to the teacher branch and see only classrooms they personally teach: none.
  if (actor.role === 'ADMIN' || actor.role === 'SUPER_ADMIN') return null
  const mine = await prisma.classTeacher.findMany({
    where: { user_id: actor.id }, select: { classroom_id: true },
  })
  return mine.map((m) => m.classroom_id)
}

/** Throws if a teacher reaches for a classroom that is not theirs. */
export async function assertMyClassroom(actor: { id: number; role: string }, classroomId: number) {
  const ids = await myClassroomIds(actor)
  if (ids && !ids.includes(Number(classroomId)))
    throw createError({ statusCode: 403, message: 'That classroom is not one of yours.' })
}
