import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'

/**
 * Move a child to a classroom at a different branch, going forward only.
 *
 * Deliberately does not touch anything already on the books: past attendance, invoices
 * and incidents keep the branch they actually happened at, so a transfer never rewrites
 * history that was true at the time.
 *
 * No extra branch check is written here — both lookups go through the scoped client, so
 * an admin who covers only one branch simply cannot find a child or a classroom outside
 * it. Moving a child between two branches therefore requires covering both; a super
 * admin, whose scope is everything, can always do it.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const classroomId = Number(b.classroomId)
  if (!id || !classroomId) throw createError({ statusCode: 400, message: 'Choose the child and the classroom they are joining.' })

  const child = await prisma.child.findUnique({
    where: { id }, include: { classroom: true, centre: true },
  })
  if (!child) throw createError({ statusCode: 404, message: 'That child was not found.' })

  const room = await prisma.classroom.findUnique({
    where: { id: classroomId }, include: { centre: true },
  })
  if (!room)
    throw createError({
      statusCode: 404,
      message: 'That classroom was not found, or is at a branch you do not cover — moving a child across branches needs access to both.',
    })

  if (room.centre_id === child.centre_id && room.id === child.classroom_id)
    throw createError({ statusCode: 400, message: 'That is already their classroom.' })

  const before = { branch: child.centre.name, classroom: child.classroom?.name ?? null, program: child.program }
  const updated = await prisma.child.update({
    where: { id },
    data: { centre_id: room.centre_id, classroom_id: room.id, program: room.program },
    include: { classroom: true, centre: true },
  })
  const after = { branch: updated.centre.name, classroom: updated.classroom?.name ?? null, program: updated.program }
  const changed = diff(before, after)

  await record(event, {
    action: room.centre_id === child.centre_id ? 'CHILD_CLASSROOM_CHANGED' : 'CHILD_TRANSFERRED',
    severity: room.centre_id === child.centre_id ? 'NOTICE' : 'WARNING',
    entity: 'Child', entityId: id, entityLabel: child.full_name,
    before: changed.before, after: changed.after, reason: b.reason || null,
  })

  return { ok: true, branch: updated.centre.name, classroom: updated.classroom?.name ?? null }
})
