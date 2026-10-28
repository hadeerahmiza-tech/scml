import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

/**
 * All active children in the branch, regardless of the teacher's own classrooms.
 * Used by the incident form: a child from another class can be involved.
 * Returns only the fields the picker needs — no contact details or IDs to mask.
 */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const rows = await prisma.child.findMany({
    where: { deleted_at: null, status: 'ACTIVE' },
    select: { id: true, full_name: true, nickname: true, classroom_id: true, classroom: { select: { name: true } } },
    orderBy: { full_name: 'asc' },
  })
  return rows.map(c => ({ id: c.id, full_name: c.full_name, nickname: c.nickname, classroom_id: c.classroom_id, classroom: c.classroom?.name }))
})
