import { requireStaff, requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const id = q.id ? Number(q.id) : null
  if (id) {
    // Admin deleting a single entry from the day's log — soft-delete, keeps the audit trail.
    requireAdmin(event)
    const entry = await prisma.careLog.update({ where: { id }, data: { deleted_at: new Date() } })
    await record(event, { action: 'CARE_ENTRY_DELETED', entity: 'CareLog', entityId: id, after: { type: entry.type } })
    return { ok: true }
  }
  requireStaff(event)
  const batchId = String(q.batchId || '')
  if (!batchId) throw createError({ statusCode: 400, message: 'Nothing to undo.' })
  const r = await prisma.careLog.deleteMany({ where: { batch_id: batchId } })
  await record(event, { action: 'CARE_UNDONE', entity: 'CareLog', entityLabel: batchId, after: { removed: r.count } })
  return { ok: true, removed: r.count }
})
