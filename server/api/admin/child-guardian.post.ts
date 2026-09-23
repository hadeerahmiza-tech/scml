import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — link an existing parent account to a child, from the child's side. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const childId = Number(b.childId)
  const parentId = Number(b.parentId)
  if (!childId || !parentId) throw createError({ statusCode: 400, message: 'Child and parent are required.' })

  const [child, parent] = await Promise.all([
    prisma.child.findUnique({ where: { id: childId } }),
    prisma.user.findUnique({ where: { id: parentId } }),
  ])
  if (!child) throw createError({ statusCode: 404, message: 'Child not found.' })
  if (!parent) throw createError({ statusCode: 404, message: 'Parent not found.' })
  if (parent.role !== 'PARENT') throw createError({ statusCode: 403, message: 'Only parent accounts can be linked as guardians.' })

  const already = await prisma.childGuardian.findFirst({ where: { child_id: childId, user_id: parentId } })
  if (already) throw createError({ statusCode: 409, message: `${parent.full_name} is already linked to this child.` })

  const guardian = await prisma.childGuardian.create({
    data: {
      child_id: childId, user_id: parentId, name: parent.full_name,
      relationship: b.relationship || 'GUARDIAN', phone: parent.phone || '', email: parent.email,
      is_primary: false, is_billing: false,
    },
  })

  await record(event, {
    action: 'CHILD_GUARDIAN_LINKED', entity: 'Child', entityId: childId,
    entityLabel: child.full_name, after: { guardian_id: guardian.id, parent_id: parentId, parent_name: parent.full_name },
  })

  return { ok: true, id: guardian.id }
})
