import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { startSession } from '~~/server/services/nfcAssign'
import { resolveScope, assertManageableUser } from '~~/server/utils/centre'

export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const { targetType, targetId } = await readBody(event)
  if (!['CHILD', 'STAFF'].includes(targetType)) throw createError({ statusCode: 400, message: 'Choose a child or a staff member.' })

  // A child is found only at my branches; a staff member must belong only to them.
  if (targetType === 'STAFF') await assertManageableUser(await resolveScope(event), actor, Number(targetId))
  // The branches whose readers may offer the card: the child's, or the staff member's.
  let label: string | undefined
  let centreIds: number[] = []
  if (targetType === 'CHILD') {
    const c = await prisma.child.findUnique({ where: { id: Number(targetId) } })
    label = c?.full_name; if (c) centreIds = [c.centre_id]
  } else {
    const u = await prisma.user.findUnique({ where: { id: Number(targetId) }, include: { centres: { select: { centre_id: true } } } })
    label = u?.full_name; centreIds = (u?.centres || []).map((r) => r.centre_id)
  }
  if (!label) throw createError({ statusCode: 404, message: 'Not found.' })

  const session = await startSession({ targetType, targetId: Number(targetId), targetLabel: label, startedBy: actor.id, centreIds })
  return { ok: true, session }
})
