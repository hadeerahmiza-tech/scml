import { prisma } from '../utils/prisma'

/**
 * Single entry point for notifications, so push can be added in one place later.
 */
export async function notify(userIds: number[], n: {
  title: string; body?: string; link?: string; kind?: string; entity?: string; entityId?: number
}) {
  const ids = [...new Set(userIds)].filter(Boolean)
  if (!ids.length) return 0
  await prisma.notification.createMany({
    data: ids.map((user_id) => ({
      user_id, title: n.title, body: n.body ?? null, link: n.link ?? null,
      kind: n.kind || 'INFO', entity: n.entity ?? null, entity_id: n.entityId ?? null,
    })),
  })
  return ids.length
}

/**
 * The admins who should hear about something at one branch: that branch's own admins,
 * plus every super admin, who answers for the whole group.
 *
 * Called with no branch it means the group as a whole, so only super admins — a branch
 * admin has no business being paged about another branch. `User` and `UserCentre` are not
 * branch-scoped models, so this reads normally.
 */
export async function adminsFor(centre?: number | number[] | null) {
  const ids = (Array.isArray(centre) ? centre : centre == null ? [] : [centre]).filter(Boolean)
  const admins = await prisma.user.findMany({
    where: {
      status: 'ACTIVE', deleted_at: null,
      OR: [
        { role: 'SUPER_ADMIN' },
        ...(ids.length
          ? [{ role: 'ADMIN' as const, centres: { some: { centre_id: { in: ids } } } }]
          : []),
      ],
    },
    select: { id: true },
  })
  return admins.map((a) => a.id)
}

/** The branches a staff member works at, for deciding who to tell about them. */
export async function centresOfUser(userId: number) {
  const rows = await prisma.userCentre.findMany({
    where: { user_id: userId }, select: { centre_id: true },
  })
  return rows.map((r) => r.centre_id)
}

/** Teachers of a child's classroom plus the admins who cover that branch. */
export async function staffForChild(childId: number) {
  const child = await prisma.child.findUnique({
    where: { id: childId },
    include: { classroom: { include: { teachers: true } } },
  })
  return {
    child,
    userIds: [
      ...(child?.classroom?.teachers.map((t) => t.user_id) || []),
      ...(await adminsFor(child?.centre_id)),
    ],
  }
}

/** Parents linked to a child (guardians that have a login). */
export async function parentsForChild(childId: number) {
  const gs = await prisma.childGuardian.findMany({ where: { child_id: childId, user_id: { not: null } } })
  return gs.map((g) => g.user_id!).filter(Boolean)
}

export async function parentsForClassroom(classroomId: number) {
  const children = await prisma.child.findMany({ where: { classroom_id: classroomId, deleted_at: null } })
  const gs = await prisma.childGuardian.findMany({
    where: { child_id: { in: children.map((c) => c.id) }, user_id: { not: null } },
  })
  return [...new Set(gs.map((g) => g.user_id!))]
}
