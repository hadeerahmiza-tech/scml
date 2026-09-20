import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const batchId = String(getQuery(event).batchId || '')
  if (!batchId) throw createError({ statusCode: 400, message: 'Nothing to undo.' })
  const r = await prisma.careLog.deleteMany({ where: { batch_id: batchId } })
  await record(event, { action: 'CARE_UNDONE', entity: 'CareLog', entityLabel: batchId, after: { removed: r.count } })
  return { ok: true, removed: r.count }
})
