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

/** Teachers of a child's classroom plus every admin — the people who must act on a note. */
export async function staffForChild(childId: number) {
  const child = await prisma.child.findUnique({
    where: { id: childId },
    include: { classroom: { include: { teachers: true } } },
  })
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE', deleted_at: null } })
  return {
    child,
    userIds: [
      ...(child?.classroom?.teachers.map((t) => t.user_id) || []),
      ...admins.map((a) => a.id),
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
