import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — unlink a parent from a child, from the child's side. Does not touch that parent's other children. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const q = getQuery(event)
  const childId = Number(q.childId)
  const parentId = Number(q.parentId)
  if (!childId || !parentId) throw createError({ statusCode: 400, message: 'Child and parent are required.' })

  // Through the scoped client: a child at another branch is not found.
  const child = await prisma.child.findUnique({ where: { id: childId }, select: { id: true } })
  if (!child) throw createError({ statusCode: 404, message: 'That link was not found.' })
  const guardian = await prisma.childGuardian.findFirst({ where: { child_id: childId, user_id: parentId } })
  if (!guardian) throw createError({ statusCode: 404, message: 'That link was not found.' })

  await prisma.childGuardian.delete({ where: { id: guardian.id } })

  await record(event, {
    action: 'CHILD_GUARDIAN_UNLINKED', entity: 'Child', entityId: childId,
    after: { removed_guardian_id: guardian.id, parent_id: parentId },
  })

  return { ok: true }
})
