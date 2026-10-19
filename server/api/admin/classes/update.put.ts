import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'

/** Admin only — edit an existing classroom's name/program/capacity/notes and which teachers teach it. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'Classroom ID is required.' })
  if (!b.name?.trim()) throw createError({ statusCode: 400, message: 'Classroom name is required.' })
  if (!b.program) throw createError({ statusCode: 400, message: 'Choose a program.' })

  const room = await prisma.classroom.findUnique({ where: { id } })
  if (!room) throw createError({ statusCode: 404, message: 'Classroom not found.' })

  const name = b.name.trim()
  // Unique within the branch, so the clash check has to be scoped to it too.
  if (name !== room.name && await prisma.classroom.findFirst({ where: { name, centre_id: room.centre_id } }))
    throw createError({ statusCode: 409, message: `A classroom called "${name}" already exists at this branch.` })

  const teacherIds: number[] = Array.isArray(b.teacherIds) ? b.teacherIds.map(Number) : []
  const after = await prisma.$transaction(async (tx) => {
    const updated = await tx.classroom.update({
      where: { id },
      data: { name, program: b.program, capacity: Number(b.capacity) || 10, notes: b.notes?.trim() || null },
    })
    await tx.classTeacher.deleteMany({ where: { classroom_id: id } })
    for (const uid of teacherIds) {
      await tx.classTeacher.create({ data: { classroom_id: id, user_id: uid, is_lead: true } }).catch(() => {})
    }
    return updated
  })

  const d = diff(
    { name: room.name, program: room.program, capacity: room.capacity, notes: room.notes },
    { name: after.name, program: after.program, capacity: after.capacity, notes: after.notes },
  )
  if (Object.keys(d.after).length) {
    await record(event, {
      action: 'CLASSROOM_UPDATED', entity: 'Classroom', entityId: id,
      entityLabel: after.name, before: d.before, after: d.after,
    })
  }

  return { ok: true }
})
