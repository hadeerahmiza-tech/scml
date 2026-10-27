import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myClassroomIds } from '~~/server/utils/scope'
import { resolveScope, centreWhere } from '~~/server/utils/centre'

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const scope = await resolveScope(event)
  const childId = Number(getQuery(event).childId)
  if (!childId) throw createError({ statusCode: 400, message: 'Choose a child.' })

  /**
   * Observation carries no centre_id, so a bare child id reaches any child's record at
   * any branch unless the branch is asserted through the child. The classroom goes with
   * it: a teacher reading another class's developmental notes is the same leak, one room
   * wide instead of one branch.
   */
  const child: any = { ...centreWhere(scope) }
  const mine = await myClassroomIds(actor)
  if (mine) child.classroom_id = { in: mine }

  return prisma.observation.findMany({
    where: { child_id: childId, deleted_at: null, child },
    orderBy: { observed_on: 'desc' },
    include: { domain: true, photos: { select: { id: true, file_id: true } } },
  })
})
