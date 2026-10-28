import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { allCentres } from '~~/server/utils/prisma.unscoped'
import { record } from '~~/server/utils/audit'
import { notify, adminsFor } from '~~/server/services/notify'

/**
 * Admin only — ask for a child at another branch, found by their student ID, to join a
 * classroom at this one. Moving a child between branches is a super admin's decision, so
 * this only records the request and tells them; nothing about the child changes yet.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const studentId = String(b.studentId || '').trim()
  if (!studentId) throw createError({ statusCode: 400, message: 'Enter the child’s student ID.' })

  // The classroom they would join, through the scoped client: only one of this admin's own.
  const room = await prisma.classroom.findFirst({
    where: { id: Number(b.classroomId) || 0, is_active: true }, include: { centre: true },
  })
  if (!room) throw createError({ statusCode: 400, message: 'Choose a classroom at your branch for them to join.' })

  const db = allCentres('the child being asked for is at another branch')
  const child = await db.child.findUnique({ where: { student_id: studentId }, include: { centre: true } })
  if (!child) throw createError({ statusCode: 404, message: `No child has student ID ${studentId}.` })
  if (child.status === 'PENDING')
    throw createError({ statusCode: 400, message: `${child.full_name} is still waiting to be placed at ${child.centre.name}.` })
  if (child.centre_id === room.centre_id)
    throw createError({ statusCode: 400, message: `${child.full_name} is already at ${room.centre.name}. Change their classroom from their record.` })
  const waiting = await db.transferRequest.findFirst({ where: { child_id: child.id, status: 'PENDING' } })
  if (waiting)
    throw createError({ statusCode: 409, message: `A move for ${child.full_name} is already waiting for a super admin.` })

  const request = await db.transferRequest.create({
    data: {
      child_id: child.id, from_centre_id: child.centre_id, to_centre_id: room.centre_id,
      classroom_id: room.id, note: String(b.note || '').trim().slice(0, 500) || null, requested_by: actor.id,
    },
  })

  await notify((await adminsFor(null)).filter((id) => id !== actor.id), {
    title: `Transfer request — ${child.full_name}`,
    body: `${child.centre.name} → ${room.centre.name} (${room.name}) · student ID ${child.student_id}`,
    link: '/admin/approvals', kind: 'APPROVAL', entity: 'Child', entityId: child.id,
  })
  await record(event, {
    action: 'TRANSFER_REQUESTED', entity: 'Child', entityId: child.id, entityLabel: child.full_name,
    centreId: room.centre_id, reason: request.note,
    after: { student_id: child.student_id, from: child.centre.name, to: room.centre.name, classroom: room.name },
  })
  return { ok: true, id: request.id }
})
