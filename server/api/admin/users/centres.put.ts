import { requireSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'
import { notify } from '~~/server/services/notify'
import { resolveScope, assertUserInScope, isInScope } from '~~/server/utils/centre'

/**
 * Set which branches a staff member works at. Someone may work at more than one — a
 * relief teacher covering both — and one of them is where they land at sign-in.
 *
 * A parent has exactly one: their home branch. Changing it is how a super admin answers
 * a parent's request to move branch, and the parent is told.
 *
 * Super admin only: a person's branches are a question about more than one branch by
 * definition, and moving someone between branches is the super admin's call. The scope
 * checks below stay as a second line should that ever be relaxed.
 */
export default defineEventHandler(async (event) => {
  requireSuperAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })

  const scope = await resolveScope(event)
  await assertUserInScope(scope, id)

  const user = await prisma.user.findUnique({
    where: { id }, include: { centres: true },
  })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })
  const asked = [...new Set((Array.isArray(b.centreIds) ? b.centreIds : []).map(Number).filter(Boolean))]
  if (user.role === 'PARENT' && asked.length !== 1)
    throw createError({ statusCode: 400, message: 'A parent has one home branch.' })
  for (const cid of asked) if (!isInScope(scope, cid))
    throw createError({ statusCode: 403, message: 'That branch is not one of yours.' })

  const existing = user.centres.map((c) => c.centre_id)
  // Only the branches this admin can see are up for change.
  const editable = existing.filter((cid) => isInScope(scope, cid))
  const untouched = existing.filter((cid) => !isInScope(scope, cid))
  const toAdd = asked.filter((cid) => !existing.includes(cid))
  const toRemove = editable.filter((cid) => !asked.includes(cid))

  const next = [...untouched, ...asked]
  if (!next.length)
    throw createError({ statusCode: 400, message: 'A staff member needs at least one branch.' })

  // One primary — where they land at sign-in. Keep theirs if it survives, else the first.
  const primaryAsked = Number(b.primaryCentreId) || 0
  const primary = next.includes(primaryAsked)
    ? primaryAsked
    : (user.centres.find((c) => c.is_primary && next.includes(c.centre_id))?.centre_id ?? next[0])

  await prisma.$transaction(async (tx) => {
    if (toRemove.length)
      await tx.userCentre.deleteMany({ where: { user_id: id, centre_id: { in: toRemove } } })
    for (const centre_id of toAdd)
      await tx.userCentre.create({ data: { user_id: id, centre_id, is_primary: false } })
    await tx.userCentre.updateMany({ where: { user_id: id }, data: { is_primary: false } })
    await tx.userCentre.updateMany({ where: { user_id: id, centre_id: primary }, data: { is_primary: true } })
  })

  const names = await prisma.centre.findMany({
    where: { id: { in: [...existing, ...next] } }, select: { id: true, name: true },
  })
  const nameOf = (cid: number) => names.find((n) => n.id === cid)?.name ?? String(cid)
  const changed = diff(
    { branches: existing.map(nameOf).sort() },
    { branches: next.map(nameOf).sort() },
  )

  if (user.role === 'PARENT' && changed.after.branches)
    await notify([id], {
      title: `Your home branch is now ${nameOf(primary)}`,
      body: 'New registrations go to this branch. Your children stay at the branch they are enrolled in.',
      link: '/profile', kind: 'INFO', entity: 'User', entityId: id,
    })

  await record(event, {
    action: 'USER_BRANCHES_CHANGED', severity: 'WARNING', entity: 'User',
    entityId: id, entityLabel: user.full_name,
    before: changed.before, after: { ...changed.after, primary: nameOf(primary) },
  })

  return { ok: true, branches: next.length }
})
