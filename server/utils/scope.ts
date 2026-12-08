import type { H3Event } from 'h3'
import { prisma } from './prisma'
import { requireRole } from './auth'

/**
 * Being a parent here is a relationship to a child, not a role.
 *
 * A teacher may have their own child at the centre, and the data model already treats
 * parenthood that way — `myChildren` resolves from ChildGuardian and never looks at a
 * role. So the gate is "signed in, and a guardian of someone", which lets a teacher open
 * their own child's pages while keeping full teacher access. It grants nothing extra:
 * every parent endpoint is still confined to their own children by `myChildren` and
 * `assertMyChild`.
 */
export async function requireParent(event: H3Event) {
  const actor = requireRole(event, ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'PARENT'])
  if (actor.role !== 'PARENT') {
    const link = await prisma.childGuardian.findFirst({
      where: { user_id: actor.id, child: { deleted_at: null } },
      select: { id: true },
    })
    if (!link) throw createError({ statusCode: 403, message: 'You do not have access to this.' })
  }
  return actor
}

export async function myChildren(userId: number) {
  const gs = await prisma.childGuardian.findMany({
    where: { user_id: userId },
    include: { child: { include: { classroom: true } } },
  })
  const seen = new Set<number>()
  return gs.map((g) => g.child).filter((c) => c && !c.deleted_at && !seen.has(c.id) && seen.add(c.id))
}

/**
 * A parent's children in the order every parent screen shows them: enrolled children
 * first, eldest first. The eldest active child is also the one whose branch the parent
 * screens open on (server/utils/brand.ts).
 */
export async function myChildrenEldestFirst(userId: number) {
  return ((await myChildren(userId)).filter(Boolean) as NonNullable<Awaited<ReturnType<typeof myChildren>>[number]>[])
    .sort((a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE') || +a.dob - +b.dob || a.id - b.id)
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

/**
 * Incidents a teacher may see: in one of their classrooms, involving one of their
 * children, or reported by them (a playground incident can involve another class).
 * For a `where`; an admin (null) gets no narrowing. The list and the red badge share it,
 * so a teacher is never counted an incident they cannot open.
 */
export function incidentsOfRooms(mine: number[] | null, actorId: number) {
  if (!mine) return {}
  return {
    OR: [
      { classroom_id: { in: mine } },
      { parties: { some: { child: { classroom_id: { in: mine } } } } },
      { reported_by: actorId },
    ],
  }
}

/**
 * Activities that touch a teacher's classrooms: aimed at one, about a child in one, or
 * with a participant from one. For a `where`; an admin (null) gets no narrowing.
 */
export function activitiesOfRooms(mine: number[] | null) {
  if (!mine) return {}
  const inMine = { classroom_id: { in: mine } }
  return { OR: [inMine, { child: inMine }, { participants: { some: { child: inMine } } }] }
}

/** Throws unless every one of these children is in a teacher's classrooms. */
export async function assertChildrenInMyRooms(actor: { id: number; role: string }, childIds: number[]) {
  const mine = await myClassroomIds(actor)
  if (!mine || !childIds.length) return
  const ok = await prisma.child.count({ where: { id: { in: childIds }, classroom_id: { in: mine } } })
  if (ok !== new Set(childIds).size)
    throw createError({ statusCode: 403, message: 'That child is not in one of your classrooms.' })
}

/** Throws if a teacher reaches for a classroom that is not theirs. */
export async function assertMyClassroom(actor: { id: number; role: string }, classroomId: number) {
  const ids = await myClassroomIds(actor)
  if (ids && !ids.includes(Number(classroomId)))
    throw createError({ statusCode: 403, message: 'That classroom is not one of yours.' })
}
