import { requireRole } from '~~/server/utils/auth'
import { allCentres } from '~~/server/utils/prisma.unscoped'
import { notify, adminsFor } from '~~/server/services/notify'
import { record } from '~~/server/utils/audit'

/**
 * A parent asks to move their home branch. Only a super admin can make the change (on the
 * People screen), so this tells every super admin and leaves the decision with them.
 */
export default defineEventHandler(async (event) => {
  const actor = requireRole(event, ['PARENT'])
  const b = await readBody(event)
  const reason = String(b.reason || '').trim()
  if (reason.length < 5) throw createError({ statusCode: 400, message: 'Say briefly why you want to move.' })

  const db = allCentres('a parent may ask to move to any open branch')
  const to = await db.centre.findFirst({ where: { id: Number(b.centreId), is_active: true }, select: { id: true, name: true } })
  if (!to) throw createError({ statusCode: 400, message: 'Choose a branch that is open.' })
  const home = await db.userCentre.findFirst({
    where: { user_id: actor.id }, orderBy: [{ is_primary: 'desc' }, { id: 'asc' }],
    select: { centre: { select: { id: true, name: true } } },
  })
  if (home?.centre.id === to.id) throw createError({ statusCode: 400, message: `${to.name} is already your home branch.` })

  const superAdmins = await adminsFor(null)
  await notify(superAdmins, {
    title: `Branch change request — ${actor.full_name}`,
    body: `${home?.centre.name ?? 'No home branch'} → ${to.name}. ${reason}`.slice(0, 500),
    link: '/admin/users', kind: 'APPROVAL', entity: 'User', entityId: actor.id,
  })
  await record(event, {
    action: 'BRANCH_CHANGE_REQUESTED', entity: 'User', entityId: actor.id, entityLabel: actor.full_name,
    centreId: home?.centre.id ?? null, reason,
    after: { from: home?.centre.name ?? null, to: to.name },
  })
  return { ok: true, notified: superAdmins.length }
})
