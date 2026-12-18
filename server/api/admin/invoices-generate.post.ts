import { requireAdmin } from '~~/server/utils/auth'
import { generateInvoices } from '~~/server/services/billing'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const { year, month, commit } = await readBody(event)
  const y = Number(year) || new Date().getFullYear()
  const m = Number(month) || new Date().getMonth() + 1
  const preview = await generateInvoices(y, m, !!commit, actor.id)
  if (commit) await record(event, {
    action: 'INVOICE_GENERATED', entity: 'Invoice', entityLabel: `${m}/${y}`,
    after: {
      created: preview.filter((p) => p.status === 'created').length,
      failed: preview.filter((p) => p.status === 'failed').length,
    },
  })
  return { year: y, month: m, committed: !!commit, preview }
})
