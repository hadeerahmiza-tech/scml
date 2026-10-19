import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { commitRows, type Parsed } from '~~/server/services/import'
import { record } from '~~/server/utils/audit'

const ENT: Record<string, string> = { CHILD: 'children', STAFF: 'staff', CLASSROOM: 'classrooms' }

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  const { mode = 'SKIP_ERRORS' } = (await readBody(event)) || {}

  const batch = await prisma.importBatch.findUnique({ where: { id }, include: { rows: true } })
  if (!batch) throw createError({ statusCode: 404, message: 'That import was not found.' })
  if (batch.status === 'COMPLETED') throw createError({ statusCode: 400, message: 'This import has already been committed.' })

  const entity = ENT[batch.entity]
  const rows: Parsed[] = batch.rows.map((r) => ({
    row_number: r.row_number, raw: r.raw as any, parsed: revive(r.parsed as any),
    errors: (r.errors as any) || [], verdict: r.verdict as any,
    before: r.before, target_type: r.target_type || undefined, target_id: r.target_id || undefined,
  }))

  await prisma.importBatch.update({ where: { id }, data: { status: 'COMMITTING', mode } })
  const { created, updated } = await commitRows(entity, id, rows, mode, batch.centre_id)

  for (const r of rows) {
    if (r.target_id) {
      await prisma.importRow.updateMany({
        where: { batch_id: id, row_number: r.row_number },
        data: { target_type: r.target_type, target_id: r.target_id },
      })
    }
  }
  const done = await prisma.importBatch.update({
    where: { id },
    data: {
      status: 'COMPLETED', committed_at: new Date(), created_count: created, updated_count: updated,
      skipped_count: rows.filter((r) => r.verdict === 'UNCHANGED').length,
    },
  })
  await record(event, {
    action: 'IMPORT_COMMITTED', severity: 'NOTICE', entity: 'ImportBatch', entityId: id,
    entityLabel: batch.file_name, after: { created, updated, entity },
  })
  return { ok: true, created, updated, batch: done }
})

/** JSON round-trips dates to strings; the commit layer needs Date objects back. */
function revive(p: any) {
  const out: any = {}
  for (const [k, v] of Object.entries(p || {})) {
    out[k] = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? new Date(v) : v
  }
  return out
}
