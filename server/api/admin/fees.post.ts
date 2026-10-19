import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, singleCentre, assertInScope } from '~~/server/utils/centre'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  if (!b.name?.trim() || !b.amount) throw createError({ statusCode: 400, message: 'A fee plan needs a name and an amount.' })
  const childId = b.childId ? Number(b.childId) : null

  // Branches set their own fees, so a plan belongs to exactly one. Where the plan already
  // targets a child or a classroom, that record decides; otherwise it must be stated.
  const scope = await resolveScope(event)
  const target = childId
    ? await prisma.child.findUnique({ where: { id: childId }, select: { centre_id: true } })
    : b.classroomId
      ? await prisma.classroom.findUnique({ where: { id: Number(b.classroomId) }, select: { centre_id: true } })
      : null
  const centreId = target?.centre_id ?? (b.centre_id ? Number(b.centre_id) : singleCentre(scope))
  if (!centreId) throw createError({ statusCode: 400, message: 'Choose which branch this fee plan is for.' })
  assertInScope(scope, centreId)

  const p = await prisma.feePlan.create({
    data: {
      name: b.name.trim(), amount: Number(b.amount), cycle: b.cycle || 'MONTHLY',
      centre_id: centreId,
      // a child-specific fee ignores program/classroom targeting — it always bills that one child
      child_id: childId,
      program: childId ? null : (b.program || null),
      classroom_id: childId ? null : (b.classroomId ? Number(b.classroomId) : null),
      excluded_child_ids: childId ? [] : (Array.isArray(b.excludedChildIds) ? b.excludedChildIds.map(Number) : []),
    },
  })
  await record(event, { action: 'FEE_PLAN_CHANGED', severity: 'WARNING', entity: 'FeePlan', entityId: p.id, entityLabel: p.name, after: { amount: Number(p.amount), cycle: p.cycle } })
  return { ok: true, id: p.id }
})
