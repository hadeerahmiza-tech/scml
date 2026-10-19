import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, singleCentre, assertInScope } from '~~/server/utils/centre'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  if (!b.name?.trim()) throw createError({ statusCode: 400, message: 'Classroom name is required.' })
  if (!b.program) throw createError({ statusCode: 400, message: 'Choose a program.' })

  // A name is unique within a branch, not across the group: both branches may have a
  // "Rama-rama". Someone who covers one branch gets it filled in; a super admin, who
  // covers all of them, has to say which.
  const scope = await resolveScope(event)
  const centreId = b.centre_id ? Number(b.centre_id) : singleCentre(scope)
  if (!centreId) throw createError({ statusCode: 400, message: 'Choose which branch this classroom belongs to.' })
  assertInScope(scope, centreId)

  if (await prisma.classroom.findFirst({ where: { name: b.name.trim(), centre_id: centreId } }))
    throw createError({ statusCode: 409, message: `A classroom called "${b.name.trim()}" already exists at this branch.` })

  const room = await prisma.classroom.create({
    data: {
      name: b.name.trim(), program: b.program, capacity: Number(b.capacity) || 10,
      notes: b.notes || null, centre_id: centreId,
    },
  })
  if (Array.isArray(b.teacherIds)) {
    for (const t of b.teacherIds) {
      await prisma.classTeacher.create({ data: { classroom_id: room.id, user_id: Number(t), is_lead: true } }).catch(() => {})
    }
  }
  await record(event, { action: 'CLASSROOM_CREATED', entity: 'Classroom', entityId: room.id, entityLabel: room.name, after: { program: room.program } })
  return { ok: true, id: room.id }
})
