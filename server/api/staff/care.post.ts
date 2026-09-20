import { randomUUID } from 'node:crypto'
import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'
import { record } from '~~/server/utils/audit'
import { myClassroomIds } from '~~/server/utils/scope'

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
  const date = today()
  const at = b.at ? new Date(b.at) : new Date()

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
    after: { type: b.type, children: childIds.length, batch_id },
  })
  return { ok: true, batch_id, count: childIds.length }
})
