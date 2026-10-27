import { requireAdmin, isSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, parentsForChild } from '~~/server/services/notify'

/** The admin decides the classroom — and therefore the programme. */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const { id, classroomId, approve, reason } = await readBody(event)
  const child = await prisma.child.findUnique({ where: { id: Number(id) } })
  if (!child) throw createError({ statusCode: 404, message: 'That child was not found.' })
  if (child.status !== 'PENDING') throw createError({ statusCode: 400, message: 'That registration has already been handled.' })

  if (!approve) {
    if (!reason?.trim()) throw createError({ statusCode: 400, message: 'Give a reason so the parent knows why.' })
    await prisma.child.update({ where: { id: child.id }, data: { status: 'WITHDRAWN', deleted_at: new Date() } })
    await notify(await parentsForChild(child.id), {
      title: `Registration for ${child.full_name} was not accepted`,
      body: reason, link: '/parent', kind: 'APPROVAL',
    })
    await record(event, {
      action: 'CHILD_REGISTRATION_REJECTED', severity: 'WARNING', entity: 'Child',
      entityId: child.id, entityLabel: child.full_name, reason,
    })
    return { ok: true }
  }

  if (!classroomId) throw createError({ statusCode: 400, message: 'Choose the classroom this child joins.' })
  const room = await prisma.classroom.findUnique({ where: { id: Number(classroomId) } })
  if (!room) throw createError({ statusCode: 400, message: 'That classroom does not exist.' })
  // A child joins a classroom at the branch they applied to. Placing them at another
  // branch moves them there, which is a super admin's decision.
  if (room.centre_id !== child.centre_id && !isSuperAdmin(actor))
    throw createError({ statusCode: 403, message: 'That classroom is at another branch. A super admin can place this child there.' })

  const updated = await prisma.child.update({
    where: { id: child.id },
    data: {
      status: 'ACTIVE', classroom_id: room.id, program: room.program, centre_id: room.centre_id,
      approved_by: actor.id, approved_at: new Date(),
    },
  })
  await notify(await parentsForChild(child.id), {
    title: `${child.full_name} is enrolled`,
    body: `They join ${room.name}. You can now see their day in the app.`,
    link: '/parent', kind: 'APPROVAL', entity: 'Child', entityId: child.id,
  })
  await record(event, {
    action: 'CHILD_APPROVED', entity: 'Child', entityId: child.id, entityLabel: child.full_name,
    before: { status: 'PENDING', classroom: null },
    after: { status: 'ACTIVE', classroom: room.name, program: room.program },
  })
  return { ok: true, classroom: room.name, program: updated.program }
})
