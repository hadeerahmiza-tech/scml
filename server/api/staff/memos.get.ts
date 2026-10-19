import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, centreWhere } from '~~/server/utils/centre'

/** A teacher sees notes for their own classrooms; an admin sees everything. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const scope = await resolveScope(event)
  const where: any = { deleted_at: null, child: { ...centreWhere(scope) } }
  if (actor.role === 'TEACHER') {
    const mine = await prisma.classTeacher.findMany({ where: { user_id: actor.id } })
    where.child = { ...where.child, classroom_id: { in: mine.map((m) => m.classroom_id) } }
  }
  if (getQuery(event).status) where.status = String(getQuery(event).status)
  const memos = await prisma.parentMemo.findMany({
    where, orderBy: [{ status: 'asc' }, { id: 'desc' }], take: 100,
    include: { child: { include: { classroom: true } }, parent: true },
  })
  return memos.map((m) => ({
    id: m.id, type: m.type, body: m.body, for_date: m.for_date, status: m.status,
    pickup_time: m.pickup_time, pickup_by: m.pickup_by, created_at: m.created_at,
    staff_reply: m.staff_reply, ack_at: m.ack_at,
    child: m.child.full_name, nickname: m.child.nickname, classroom: m.child.classroom?.name,
    parent: m.parent.full_name,
  }))
})
