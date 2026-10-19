import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myClassroomIds } from '~~/server/utils/scope'

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const mine = await myClassroomIds(actor)
  const rooms = await prisma.classroom.findMany({
    where: mine ? { id: { in: mine }, is_active: true } : { is_active: true },
    orderBy: { name: 'asc' },
    include: { _count: { select: { children: true } }, teachers: { include: { user: true } }, centre: true },
  })
  return rooms.map((r) => ({
    id: r.id, name: r.name, program: r.program, capacity: r.capacity, notes: r.notes,
    enrolled: r._count.children,
    teachers: r.teachers.map((t) => t.user.full_name),
    teacherIds: r.teachers.map((t) => t.user_id),
    // Only meaningful once a second branch exists — lets a classroom picker that spans
    // branches tell two same-named rooms apart.
    centre_id: r.centre_id, branch: r.centre.name,
  }))
})
