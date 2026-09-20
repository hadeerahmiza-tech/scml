import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  if (!b.name?.trim()) throw createError({ statusCode: 400, message: 'Classroom name is required.' })
  if (!b.program) throw createError({ statusCode: 400, message: 'Choose a program.' })
  if (await prisma.classroom.findUnique({ where: { name: b.name.trim() } }))
    throw createError({ statusCode: 409, message: `A classroom called "${b.name.trim()}" already exists.` })
  const room = await prisma.classroom.create({
    data: { name: b.name.trim(), program: b.program, capacity: Number(b.capacity) || 10, notes: b.notes || null },
  })
  if (Array.isArray(b.teacherIds)) {
    for (const t of b.teacherIds) {
      await prisma.classTeacher.create({ data: { classroom_id: room.id, user_id: Number(t), is_lead: true } }).catch(() => {})
    }
  }
  await record(event, { action: 'CLASSROOM_CREATED', entity: 'Classroom', entityId: room.id, entityLabel: room.name, after: { program: room.program } })
  return { ok: true, id: room.id }
})
