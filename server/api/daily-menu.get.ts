import { readActor } from '~~/server/utils/auth'
import { resolveScope, centreWhere } from '~~/server/utils/centre'
import { rawPrisma } from '~~/server/utils/prisma.unscoped'
import { today } from '~~/server/utils/time'

export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Please sign in to continue.' })

  const scope = await resolveScope(event)
  // Today in Malaysia: the UTC date is still yesterday until 8am, which showed
  // yesterday's menu all morning.
  return rawPrisma.dailyMenu.findMany({
    where: { date: today(), ...centreWhere(scope) },
    orderBy: { meal_slot: 'asc' },
  })
})
