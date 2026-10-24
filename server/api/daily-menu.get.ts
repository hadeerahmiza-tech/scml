import { readActor } from '~~/server/utils/auth'
import { resolveScope, centreWhere } from '~~/server/utils/centre'
import { rawPrisma } from '~~/server/utils/prisma.unscoped'

export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Please sign in to continue.' })

  const scope = await resolveScope(event)
  const today = new Date().toISOString().slice(0, 10)

  return rawPrisma.dailyMenu.findMany({
    where: { date: new Date(today), ...centreWhere(scope) },
    orderBy: { meal_slot: 'asc' },
  })
})
