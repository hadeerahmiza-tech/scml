import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { board, today } from '~~/server/services/attendance'

/** Teacher view: only their own classrooms. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const mine = await prisma.classTeacher.findMany({
    where: { user_id: actor.id }, include: { classroom: true },
  })
  const roomIds = mine.map((m) => m.classroom_id)
  const rooms = mine.map((m) => m.classroom)

  const all = await Promise.all(roomIds.map((id) => board(id)))
  const children = all.flat()

  const memos = await prisma.parentMemo.findMany({
    where: { status: 'NEW', child: { classroom_id: { in: roomIds } } },
    include: { child: true, parent: true }, orderBy: { id: 'desc' }, take: 10,
  })
  const acts = await prisma.activity.findMany({
    where: { deleted_at: null, date: today(), OR: [{ classroom_id: { in: roomIds } }, { child: { classroom_id: { in: roomIds } } }] },
    include: { classroom: true, child: true, participants: true },
  })
  return {
    classrooms: rooms.map((r) => ({ id: r.id, name: r.name, program: r.program })),
    children,
    counts: {
      total: children.length,
      in: children.filter((c) => c.state === 'IN').length,
      needTemp: children.filter((c) => c.state === 'NEED_TEMP').length,
      out: children.filter((c) => c.state === 'OUT').length,
      notIn: children.filter((c) => c.state === 'NOT_IN').length,
      fever: children.filter((c) => c.is_fever).length,
    },
    memos: memos.map((m) => ({
      id: m.id, type: m.type, body: m.body, child: m.child.nickname || m.child.full_name,
      parent: m.parent.full_name, pickup_time: m.pickup_time, for_date: m.for_date,
    })),
    todayActivities: acts.map((a) => ({
      id: a.id, title: a.title, scope: a.scope,
      where: a.classroom?.name || a.child?.full_name, participants: a.participants.length,
    })),
  }
})
