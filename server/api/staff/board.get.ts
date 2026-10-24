import { requireStaff } from '~~/server/utils/auth'
import { board } from '~~/server/services/attendance'

/**
 * Deliberately NOT scoped by classroom. Teachers take turns on the front door,
 * so whoever is on duty must be able to check in any child in the centre.
 * Care logs and activities stay restricted to a teacher's own classrooms.
 *
 * `classroomId`  — single classroom filter
 * `classroomIds` — comma-separated list (used by the care log for a teacher's own rooms)
 */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const q = getQuery(event)
  if (q.classroomId) return board(Number(q.classroomId))
  if (q.classroomIds) {
    const ids = String(q.classroomIds).split(',').map(Number).filter(Boolean)
    const lists = await Promise.all(ids.map(id => board(id)))
    return lists.flat()
  }
  return board()
})
