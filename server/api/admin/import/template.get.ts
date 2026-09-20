import { requireAdmin } from '~~/server/utils/auth'
import { buildTemplate } from '~~/server/services/xlsx'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const entity = String(getQuery(event).entity || '')
  const { wb, filename } = await buildTemplate(entity)
  await record(event, { action: 'TEMPLATE_DOWNLOADED', severity: 'INFO', entity: 'Import', entityLabel: entity })
  setHeader(event, 'Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  setHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`)
  return Buffer.from(await wb.xlsx.writeBuffer())
})
