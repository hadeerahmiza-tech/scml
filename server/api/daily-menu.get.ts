import { readActor } from '~~/server/utils/auth'
import { resolveScope, centreWhere, isInScope } from '~~/server/utils/centre'
import { rawPrisma } from '~~/server/utils/prisma.unscoped'
import { today } from '~~/server/utils/time'

export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Please sign in to continue.' })

  const scope = await resolveScope(event)
  const centreId = Number(getQuery(event).centre_id) || null
  if (centreId && !isInScope(scope, centreId)) return []

  // Today in Malaysia: the UTC date is still yesterday until 8am, which showed
  // yesterday's menu all morning.
  return rawPrisma.dailyMenu.findMany({
    where: { date: today(), ...(centreId ? { centre_id: centreId } : centreWhere(scope)) },
    orderBy: [{ centre_id: 'asc' }, { meal_slot: 'asc' }],
    include: { centre: { select: { id: true, name: true } } },
  })
})
