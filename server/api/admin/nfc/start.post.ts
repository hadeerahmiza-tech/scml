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
  const label = targetType === 'CHILD'
    ? (await prisma.child.findUnique({ where: { id: Number(targetId) } }))?.full_name
    : (await prisma.user.findUnique({ where: { id: Number(targetId) } }))?.full_name
  if (!label) throw createError({ statusCode: 404, message: 'Not found.' })

  const session = await startSession({ targetType, targetId: Number(targetId), targetLabel: label, startedBy: actor.id })
  return { ok: true, session }
})
