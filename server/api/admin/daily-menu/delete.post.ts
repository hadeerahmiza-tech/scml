import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { id } = await readBody(event)
  const row = await prisma.dailyMenu.delete({ where: { id: Number(id) } }).catch(() => null)
  if (row) {
    await record(event, {
      action: 'DAILY_MENU_REMOVED', entity: 'DailyMenu', entityId: row.id,
      entityLabel: `${row.date.toISOString().slice(0, 10)} ${row.meal_slot}`,
    })
  }
  return { ok: true }
})
