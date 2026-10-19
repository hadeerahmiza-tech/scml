import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/** Never demotable, however the request is shaped. */
const PERMANENT_SUPER_ADMIN = 'hadeerahmiza@gmail.com'

/**
 * Grant or withdraw oversight of the whole group.
 *
 * Only a super admin may do this, so the role is not something a branch admin can award
 * themselves. It replaces the hardcoded email list in the multi-centre migration as the
 * way the role is managed from here on.
 *
 * Withdrawing it leaves the person an ADMIN of whichever branches they are a member of —
 * never with nothing, which would lock them out of the console entirely.
 */
export default defineEventHandler(async (event) => {
  const actor = requireSuperAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const grant = !!b.grant
  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })

  const user = await prisma.user.findUnique({ where: { id }, include: { centres: true } })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })
  if (user.role === 'PARENT')
    throw createError({ statusCode: 400, message: 'A parent cannot be made a super admin.' })

  if (grant && user.role === 'SUPER_ADMIN') return { ok: true, role: user.role }
  if (!grant && user.role !== 'SUPER_ADMIN') return { ok: true, role: user.role }

  if (!grant) {
    if (user.email === PERMANENT_SUPER_ADMIN)
      throw createError({ statusCode: 403, message: 'That account always holds this role.' })
    if (user.id === actor.id)
      throw createError({ statusCode: 403, message: 'Ask the other super admin to withdraw your own role.' })
    const others = await prisma.user.count({
      where: { role: 'SUPER_ADMIN', deleted_at: null, id: { not: id } },
    })
    if (!others)
      throw createError({ statusCode: 409, message: 'That is the last super admin — the group would have nobody overseeing it.' })
    if (!user.centres.length)
      throw createError({
        statusCode: 409,
        message: `${user.full_name} is not a member of any branch, so stepping down would leave them with no access. Give them a branch first.`,
      })
  }

  await prisma.user.update({ where: { id }, data: { role: grant ? 'SUPER_ADMIN' : 'ADMIN' } })

  await record(event, {
    action: grant ? 'SUPER_ADMIN_GRANTED' : 'SUPER_ADMIN_WITHDRAWN',
    severity: 'CRITICAL', entity: 'User', entityId: id, entityLabel: user.full_name,
    before: { role: user.role }, after: { role: grant ? 'SUPER_ADMIN' : 'ADMIN' },
  })

  return { ok: true, role: grant ? 'SUPER_ADMIN' : 'ADMIN' }
})
