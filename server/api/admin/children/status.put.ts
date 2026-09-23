import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Admin only — deactivate (withdraw) or reactivate a child. Withdrawn children drop out of the
 *  active roll, attendance and future billing (invoice generation only bills status ACTIVE). */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const active = !!b.active
  if (!id) throw createError({ statusCode: 400, message: 'Child ID is required.' })

  const child = await prisma.child.findUnique({ where: { id } })
  if (!child) throw createError({ statusCode: 404, message: 'Child not found.' })

  if (!active && !b.reason?.trim()) throw createError({ statusCode: 400, message: 'Give a reason for deactivating this child.' })

  const data = active
    ? { status: 'ACTIVE' as const, deleted_at: null }
    : { status: 'WITHDRAWN' as const, deleted_at: new Date() }
  await prisma.child.update({ where: { id }, data })

  await record(event, {
    action: active ? 'CHILD_REACTIVATED' : 'CHILD_DEACTIVATED', severity: 'WARNING', entity: 'Child',
    entityId: id, entityLabel: child.full_name,
    before: { status: child.status }, after: { status: data.status }, reason: b.reason,
  })

  return { ok: true }
})
