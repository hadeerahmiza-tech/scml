import { requireStaff } from '~~/server/utils/auth'
import { recordStaffTemperature } from '~~/server/services/staffWellness'
import { today } from '~~/server/services/attendance'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, isInScope } from '~~/server/utils/centre'

/**
 * A staff member tapped their card on the tablet and the reading is typed in on its
 * temperature pad. Only today's check can be filled in this way.
 *
 * The first reading of the day is taken wherever the card was tapped, so a teacher
 * covering at another branch can still check in there. Changing a reading already taken
 * is for staff at one of that person's own branches.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const { checkId, celsius, outOfRangeOk } = (await readBody(event).catch(() => null)) || {}
  const id = Number(checkId)
  const check = Number.isInteger(id) && id > 0
    ? await prisma.staffWellnessCheck.findUnique({ where: { id } })
    : null
  if (!check || +check.date !== +today())
    throw createError({ statusCode: 404, message: 'That check-in was not found.' })

  if (check.celsius != null && check.user_id !== actor.id) {
    const scope = await resolveScope(event)
    // The branches they work at — not ones where they are only a parent.
    const theirs = await prisma.userCentre.findMany({ where: { user_id: check.user_id }, select: { centre_id: true } })
    if (scope.kind !== 'all' && !theirs.some((r) => isInScope(scope, r.centre_id)))
      throw createError({ statusCode: 403, message: 'That belongs to another branch.' })
  }
  return recordStaffTemperature({ checkId: check.id, celsius: Number(celsius), method: 'MANUAL', allowOutOfRange: !!outOfRangeOk })
})
