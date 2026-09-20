import { requireStaff } from '~~/server/utils/auth'
import { board } from '~~/server/services/attendance'

/**
 * Deliberately NOT scoped by classroom. Teachers take turns on the front door,
 * so whoever is on duty must be able to check in any child in the centre.
 * Care logs and activities stay restricted to a teacher's own classrooms.
 */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const c = getQuery(event).classroomId
  return board(c ? Number(c) : undefined)
})
