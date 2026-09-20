import { putFile } from '~~/server/services/storage'
import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { readSheet, mapHeaders, validateRows } from '~~/server/services/import'
import { ENTITIES } from '~~/server/services/importSpec'
import { record } from '~~/server/utils/audit'

const MAX_BYTES = 5 * 1024 * 1024
const MAX_ROWS = 2000

export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, message: 'No file was received.' })

  const file = parts.find(p => p.name === 'file')
  const entity = String(parts.find(p => p.name === 'entity')?.data.toString() || '')
  if (!file?.data?.length) throw createError({ statusCode: 400, message: 'Choose a spreadsheet to upload.' })
  if (!ENTITIES[entity]) throw createError({ statusCode: 400, message: 'Choose what kind of records this file contains.' })
  if (file.data.length > MAX_BYTES) throw createError({ statusCode: 400, message: 'That file is larger than 5 MB.' })
  // xlsx is a zip: magic bytes PK
  if (!(file.data[0] === 0x50 && file.data[1] === 0x4b))
    throw createError({ statusCode: 400, message: 'That does not look like an .xlsx file. Export it from Excel as .xlsx and try again.' })

  const name = `imports/${Date.now()}-${(file.filename || 'upload.xlsx').replace(/[^\w.\-]/g, '_')}`
  const stored = await putFile(name, file.data, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  const path = stored.url || name

  const batch = await prisma.importBatch.create({
    data: {
      entity: entity.toUpperCase() === 'CHILDREN' ? 'CHILD' : entity.toUpperCase() === 'STAFF' ? 'STAFF' : 'CLASSROOM',
      status: 'VALIDATING', file_name: file.filename || name, file_path: path,
      file_size: file.data.length, uploaded_by: actor.id,
    },
  })

  const { headers, rows } = await readSheet(file.data)
  if (rows.length > MAX_ROWS) {
    await prisma.importBatch.update({ where: { id: batch.id }, data: { status: 'FAILED' } })
    throw createError({ statusCode: 400, message: `That file has ${rows.length} rows. The limit is ${MAX_ROWS}.` })
  }

  const mapping = mapHeaders(headers, entity)
  if (mapping.missingRequired.length) {
    await prisma.importBatch.update({ where: { id: batch.id }, data: { status: 'FAILED' } })
    throw createError({
      statusCode: 400,
      message: `These required columns are missing: ${mapping.missingRequired.join(', ')}. Download the template and use its header row.`,
    })
  }

  const parsed = await validateRows(entity, headers, rows)
  await prisma.importRow.createMany({
    data: parsed.map(p => ({
      batch_id: batch.id, row_number: p.row_number, verdict: p.verdict,
      raw: p.raw, parsed: JSON.parse(JSON.stringify(p.parsed)),
      before: p.before ? JSON.parse(JSON.stringify(p.before)) : undefined,
      target_type: p.target_type, target_id: p.target_id,
      errors: p.errors.length ? p.errors : undefined,
    })),
  })
  const counts = tally(parsed)
  await prisma.importBatch.update({
    where: { id: batch.id },
    data: {
      status: 'PREVIEW', total_rows: parsed.length, error_count: counts.ERROR,
      column_map: Object.fromEntries(Object.entries(mapping.map).map(([i, c]) => [headers[+i], c.key])),
    },
  })
  await record(event, {
    action: 'IMPORT_UPLOADED', entity: 'ImportBatch', entityId: batch.id,
    entityLabel: file.filename, after: { entity, rows: parsed.length, ...counts },
  })

  return {
    batchId: batch.id, entity, total: parsed.length, counts,
    unmatchedColumns: mapping.unmatched,
    rows: parsed.map(p => ({
      row_number: p.row_number, verdict: p.verdict, errors: p.errors,
      label: label(entity, p.parsed), changes: p.changes || null,
    })),
  }
})

function tally(rows: any[]) {
  const c = { CREATE: 0, UPDATE: 0, UNCHANGED: 0, ERROR: 0 } as Record<string, number>
  rows.forEach(r => c[r.verdict]++)
  return c
}
function label(entity: string, p: any) {
  if (entity === 'children') return p.full_name || p.mykid_no || ''
  if (entity === 'staff') return p.full_name || p.email || ''
  return p.name || ''
}
