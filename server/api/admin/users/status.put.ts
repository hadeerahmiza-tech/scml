import { requireAdmin, readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, assertManageableUser } from '~~/server/utils/centre'

/** Admin only — toggle a user active/inactive. Inactive = SUSPENDED, already blocked at login. */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const active = !!b.active
  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })
  if (id === actor.id) throw createError({ statusCode: 403, message: 'You cannot deactivate your own account.' })
  await assertManageableUser(await resolveScope(event), actor, id)

  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) throw createError({ statusCode: 404, message: 'User not found.' })

  const newStatus = active ? 'ACTIVE' : 'SUSPENDED'
  await prisma.user.update({ where: { id }, data: { status: newStatus } })

  await record(event, {
    action: active ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', severity: 'NOTICE', entity: 'User', entityId: id,
    entityLabel: user.full_name, before: { status: user.status }, after: { status: newStatus },
  })

  return { ok: true }
})
