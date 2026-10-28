import { requireAdmin } from '~~/server/utils/auth'
import { allCentres } from '~~/server/utils/prisma.unscoped'
import { resolveScope, isInScope } from '~~/server/utils/centre'

/**
 * Admin only — who a student ID belongs to, before asking for that child to join this
 * branch. Says only enough to be sure it is the right child: their name and where they
 * are. Nothing else about a child at another branch is shown until the move is approved.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const studentId = String(getQuery(event).studentId || '').trim()
  if (!studentId) throw createError({ statusCode: 400, message: 'Enter the child’s student ID.' })

  const db = allCentres('a child at another branch is found by their student ID')
  const child = await db.child.findUnique({
    where: { student_id: studentId },
    select: {
      id: true, student_id: true, full_name: true, nickname: true, centre_id: true, status: true, deleted_at: true,
      centre: { select: { name: true } },
      transfers: { where: { status: 'PENDING' }, select: { id: true }, take: 1 },
    },
  })
  if (!child) throw createError({ statusCode: 404, message: `No child has student ID ${studentId}.` })

  return {
    student_id: child.student_id, full_name: child.full_name, nickname: child.nickname,
    branch: child.centre.name, centre_id: child.centre_id,
    here: isInScope(await resolveScope(event), child.centre_id),
    active: !child.deleted_at && child.status === 'ACTIVE',
    pending: child.transfers.length > 0,
  }
})
