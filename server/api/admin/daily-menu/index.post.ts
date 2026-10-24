import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, singleCentre } from '~~/server/utils/centre'

const SLOTS = ['BREAKFAST', 'MORNING_SNACK', 'LUNCH', 'AFTERNOON_SNACK', 'DINNER']

export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const { date, meal_slot, description, centre_id: rawCentre } = await readBody(event)

  if (!date) throw createError({ statusCode: 400, message: 'Pick a date.' })
  if (!SLOTS.includes(meal_slot)) throw createError({ statusCode: 400, message: 'Pick a meal slot.' })
  if (!description?.trim()) throw createError({ statusCode: 400, message: 'Describe what is being served.' })

  const scope = await resolveScope(event)
  const centreId = rawCentre ? Number(rawCentre) : singleCentre(scope)
  if (!centreId) throw createError({ statusCode: 400, message: 'Choose which branch this menu is for.' })

  const iso = new Date(date).toISOString().slice(0, 10)
  const d = new Date(iso)

  const existing = await prisma.dailyMenu.findFirst({
    where: { date: d, meal_slot, centre_id: centreId },
  })

  let row
  if (existing) {
    row = await prisma.dailyMenu.update({
      where: { id: existing.id },
      data: { description: description.trim(), created_by: actor.id },
    })
  } else {
    row = await prisma.dailyMenu.create({
      data: { date: d, meal_slot, description: description.trim(), created_by: actor.id, centre_id: centreId },
    })
  }

  await record(event, {
    action: existing ? 'DAILY_MENU_UPDATED' : 'DAILY_MENU_SET',
    entity: 'DailyMenu', entityId: row.id,
    entityLabel: `${iso} ${meal_slot}`,
  })

  return { ok: true, id: row.id }
})
