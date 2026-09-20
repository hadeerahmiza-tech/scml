import ExcelJS from 'exceljs'
import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

/** The user's own rows, in their original order, with the reason appended. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const id = Number(getRouterParam(event, 'id'))
  const batch = await prisma.importBatch.findUnique({
    where: { id }, include: { rows: { orderBy: { row_number: 'asc' } } },
  })
  if (!batch) throw createError({ statusCode: 404, message: 'That import was not found.' })

  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Data')
  const headers = Object.keys((batch.rows[0]?.raw as any) || {})
  ws.columns = [...headers, '_import_status', '_import_error'].map(h => ({ header: h, key: h, width: 20 }))
  ws.getRow(1).font = { bold: true }

  for (const r of batch.rows) {
    const raw = r.raw as any
    const errs = ((r.errors as any) || []).map((e: any) => `${e.column}: ${e.message}`).join(' | ')
    const row = ws.addRow({ ...raw, _import_status: r.verdict, _import_error: errs })
    if (r.verdict === 'ERROR') row.getCell('_import_error').font = { color: { argb: 'FFB8321F' }, bold: true }
  }
  setHeader(event, 'Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  setHeader(event, 'Content-Disposition', `attachment; filename="errors-${batch.file_name}"`)
  return Buffer.from(await wb.xlsx.writeBuffer())
})
