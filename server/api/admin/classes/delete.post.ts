import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Soft-deletes a classroom and unassigns its children — they show as "(pending)" until reassigned. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const classroomId = Number(id)
  const classroom = await prisma.classroom.findUnique({ where: { id: classroomId } })
  if (!classroom) throw createError({ statusCode: 404, message: 'Classroom not found.' })

  const affected = await prisma.$transaction(async (tx) => {
    const { count } = await tx.child.updateMany({ where: { classroom_id: classroomId }, data: { classroom_id: null } })
    await tx.classroom.update({ where: { id: classroomId }, data: { is_active: false } })
    return count
  })

  await record(event, {
    action: 'CLASSROOM_DELETED', severity: 'NOTICE', entity: 'Classroom', entityId: classroomId,
    entityLabel: classroom.name, after: { children_unassigned: affected },
  })

  return { ok: true, children_unassigned: affected }
})
