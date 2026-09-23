import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — link/unlink children to/from a parent. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const parentId = Number(b.parentId)
  const childIds = Array.isArray(b.childIds) ? b.childIds.map(Number) : []

  if (!parentId) throw createError({ statusCode: 400, message: 'Parent ID is required.' })

  const parent = await prisma.user.findUnique({ where: { id: parentId } })
  if (!parent) throw createError({ statusCode: 404, message: 'Parent not found.' })
  if (parent.role === 'ADMIN' || parent.role === 'TEACHER') throw createError({ statusCode: 403, message: 'Only parents can be linked to children.' })

  const current = await prisma.childGuardian.findMany({ where: { user_id: parentId } })
  const currentChildIds = current.map(c => c.child_id)

  const toRemove = currentChildIds.filter(id => !childIds.includes(id))
  const toAdd = childIds.filter(id => !currentChildIds.includes(id))

  if (toRemove.length > 0) {
    await prisma.childGuardian.deleteMany({
      where: { user_id: parentId, child_id: { in: toRemove } }
    })
  }

  if (toAdd.length > 0) {
    for (const childId of toAdd) {
      const child = await prisma.child.findUnique({ where: { id: childId } })
      if (child) {
        await prisma.childGuardian.create({
          data: {
            child_id: childId,
            user_id: parentId,
            name: parent.full_name,
            relationship: b.relationship || 'GUARDIAN',
            phone: parent.phone || '',
            email: parent.email,
            is_primary: false,
            is_billing: false,
          }
        }).catch(() => {})
      }
    }
  }

  if (toRemove.length > 0 || toAdd.length > 0) {
    await record(event, {
      action: 'PARENT_CHILDREN_UPDATED', entity: 'User', entityId: parentId,
      entityLabel: parent.full_name,
      after: { linked_child_ids: childIds, removed_count: toRemove.length, added_count: toAdd.length },
    })
  }

  return { ok: true }
})
