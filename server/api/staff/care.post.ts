import { randomUUID } from 'node:crypto'
import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { myClassroomIds } from '~~/server/utils/scope'
import { malaysianDate } from '~~/server/utils/time'
import { assertCheckedInOn } from '~~/server/services/attendance'

/** How far back staff may file an entry they could not log at the time. */
const BACKDATE_DAYS = 7
/** A little slack so a clock a minute ahead of ours is not treated as the future. */
const CLOCK_SKEW_MS = 2 * 60 * 1000

/** The Malaysian calendar date of an instant, as a UTC-midnight Date — matches `today()`. */
/**
 * One tap logs the whole class. The batch id is what makes Undo possible —
 * a teacher who taps "Nap start" for 12 children must be able to take it back.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const b = await readBody(event)
  const childIds: number[] = (b.childIds || []).map(Number).filter(Boolean)
  if (!childIds.length) throw createError({ statusCode: 400, message: 'Choose at least one child.' })
  if (!b.type) throw createError({ statusCode: 400, message: 'Choose what you are recording.' })

  const mine = await myClassroomIds(actor)
  if (mine) {
    const kids = await prisma.child.findMany({ where: { id: { in: childIds } }, select: { id: true, classroom_id: true, full_name: true } })
    const outside = kids.filter((k) => !k.classroom_id || !mine.includes(k.classroom_id))
    if (outside.length)
      throw createError({ statusCode: 403, message: `${outside.map((k) => k.full_name).join(', ')} is not in one of your classrooms.` })
  }

  const batch_id = randomUUID()
  // Staff cannot always log at the moment it happens, so `at` may be backdated —
  // but only within living memory of the day, and never into the future.
  const now = new Date()
  const at = b.at ? new Date(b.at) : now
  if (Number.isNaN(at.getTime()))
    throw createError({ statusCode: 400, message: 'That time could not be read. Use the date and time picker.' })
  if (at.getTime() > now.getTime() + CLOCK_SKEW_MS)
    throw createError({ statusCode: 400, message: 'That time is in the future. Record something that has already happened.' })
  if (at.getTime() < now.getTime() - BACKDATE_DAYS * 86400 * 1000)
    throw createError({ statusCode: 400, message: `That time is more than ${BACKDATE_DAYS} days ago. Entries can only be backdated ${BACKDATE_DAYS} days.` })
  // File the entry under the day it actually happened, not the day it was typed in.
  const date = malaysianDate(at)
  // Care is only ever logged for a child who was here on that day.
  await assertCheckedInOn(childIds, date)

  await prisma.careLog.createMany({
    data: childIds.map((child_id) => ({
      child_id, type: b.type, date, at,
      meal_slot: b.type === 'MEAL' ? (b.mealSlot || 'LUNCH') : null,
      intake: b.type === 'MEAL' ? (b.intake?.[child_id] || b.intake_all || 'SOME') : null,
      detail: b.detail || null,
      batch_id, recorded_by: actor.id,
    })),
  })
  await record(event, {
    action: 'CARE_LOGGED', severity: 'INFO', entity: 'CareLog', entityLabel: b.type,
    after: { type: b.type, children: childIds.length, batch_id, at: at.toISOString(), backdated: at.getTime() < now.getTime() - 5 * 60 * 1000 },
  })
  return { ok: true, batch_id, count: childIds.length, at, date }
})
