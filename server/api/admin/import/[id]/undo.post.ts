import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  const batch = await prisma.importBatch.findUnique({ where: { id }, include: { rows: true } })
  if (!batch) throw createError({ statusCode: 404, message: 'That import was not found.' })
  if (batch.status !== 'COMPLETED') throw createError({ statusCode: 400, message: 'Only a committed import can be undone.' })
  if (batch.undone_at) throw createError({ statusCode: 400, message: 'This import has already been undone.' })
  if (!batch.committed_at || Date.now() - +batch.committed_at > UNDO_WINDOW_MS)
    throw createError({ statusCode: 400, message: 'The 24-hour undo window for this import has passed. Change the records individually instead.' })

  // Refuse if anything imported has since been used, rather than silently removing a child who has checked in.
  const childIds = batch.rows.filter(r => r.target_type === 'Child' && r.target_id).map(r => r.target_id!)
  if (childIds.length) {
    const used = await prisma.attendance.count({ where: { child_id: { in: childIds } } })
    if (used) throw createError({
      statusCode: 409,
      message: `Cannot undo: ${used} attendance record(s) already exist for children in this import. Withdraw those children individually instead.`,
    })
  }

  let removed = 0, restored = 0
  for (const r of batch.rows) {
    if (!r.target_id || !r.target_type) continue
    if (r.verdict === 'CREATE') {
      if (r.target_type === 'Child') await prisma.child.delete({ where: { id: r.target_id } }).catch(() => {})
      if (r.target_type === 'User') await prisma.user.delete({ where: { id: r.target_id } }).catch(() => {})
      if (r.target_type === 'Classroom') await prisma.classroom.delete({ where: { id: r.target_id } }).catch(() => {})
      removed++
    } else if (r.verdict === 'UPDATE' && r.before) {
      const b: any = r.before
      const data = Object.fromEntries(Object.entries(b).filter(([k]) =>
        !['id', 'created_at', 'updated_at', 'import_batch_id'].includes(k)))
      if (r.target_type === 'Child') await prisma.child.update({ where: { id: r.target_id }, data }).catch(() => {})
      if (r.target_type === 'User') await prisma.user.update({ where: { id: r.target_id }, data }).catch(() => {})
      if (r.target_type === 'Classroom') await prisma.classroom.update({ where: { id: r.target_id }, data }).catch(() => {})
      restored++
    }
  }
  await prisma.importBatch.update({ where: { id }, data: { status: 'UNDONE', undone_at: new Date() } })
  await record(event, {
    action: 'IMPORT_UNDONE', severity: 'WARNING', entity: 'ImportBatch', entityId: id,
    entityLabel: batch.file_name, after: { removed, restored },
  })
  return { ok: true, removed, restored }
})
