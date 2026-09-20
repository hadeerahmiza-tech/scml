import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'
import { myClassroomIds } from '~~/server/utils/scope'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const q = getQuery(event)
  const date = q.date ? new Date(String(q.date)) : today()
  const where: any = { date, deleted_at: null }
  const mine = await myClassroomIds(actor)
  if (mine) where.child = { classroom_id: { in: mine } }
  if (q.classroomId) where.child = { classroom_id: Number(q.classroomId) }
  if (q.childId) where.child_id = Number(q.childId)
  const logs = await prisma.careLog.findMany({
    where, orderBy: { at: 'desc' }, take: 300,
    include: { child: true },
  })
  return logs.map((l) => ({
    id: l.id, type: l.type, at: l.at, meal_slot: l.meal_slot, intake: l.intake,
    detail: l.detail, batch_id: l.batch_id,
    child_id: l.child_id, child: l.child.nickname || l.child.full_name,
  }))
})
