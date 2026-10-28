import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope, isInScope, branchesOfUser, ensureParentHome } from '~~/server/utils/centre'

/**
 * Admin only — link/unlink children to/from a parent.
 *
 * `childIds` is the full list as this admin sees it. Links to children at branches they
 * do not cover are never in that list and are left exactly as they are: a parent with a
 * child at each branch must not lose the other one because this screen did not show it.
 * Linking a parent who already has a child elsewhere is allowed — that is a sibling at
 * another branch, and it changes nothing there.
 *
 * Only children at the parent's own branches may be linked: their home branch and where
 * their children already are. A child anywhere else belongs to a family there; moving a
 * parent to another branch is a super admin's change, made on the People screen.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const parentId = Number(b.parentId)
  const childIds: number[] = Array.isArray(b.childIds) ? [...new Set<number>(b.childIds.map(Number).filter(Boolean))] : []

  if (!parentId) throw createError({ statusCode: 400, message: 'Parent ID is required.' })

  const scope = await resolveScope(event)

  const parent = await prisma.user.findUnique({ where: { id: parentId } })
  if (!parent) throw createError({ statusCode: 404, message: 'Parent not found.' })
  if (parent.role !== 'PARENT') throw createError({ statusCode: 403, message: 'Only parents can be linked to children.' })

  // The scoped client finds only children at this admin's branches; any other id in the
  // list is not this admin's to link or unlink, and is ignored.
  const found = await prisma.child.findMany({
    where: { id: { in: childIds }, deleted_at: null }, select: { id: true, centre_id: true },
  })
  const theirs = (await branchesOfUser(parentId))?.ids ?? []
  if (theirs.length && found.some((c) => !theirs.includes(c.centre_id)))
    throw createError({ statusCode: 400, message: 'Only children at this parent’s branch can be linked.' })
  const wanted = found.map((c) => c.id)

  const current = await prisma.childGuardian.findMany({
    where: { user_id: parentId }, select: { child_id: true, child: { select: { centre_id: true } } },
  })
  const currentChildIds = current.map((c) => c.child_id)
  const toRemove = current
    .filter((c) => isInScope(scope, c.child.centre_id) && !wanted.includes(c.child_id))
    .map((c) => c.child_id)
  const toAdd = wanted.filter((id) => !currentChildIds.includes(id))

  if (toRemove.length || toAdd.length) {
    await prisma.$transaction([
      prisma.childGuardian.deleteMany({ where: { user_id: parentId, child_id: { in: toRemove } } }),
      prisma.childGuardian.createMany({
        data: toAdd.map((child_id) => ({
          child_id, user_id: parentId, name: parent.full_name,
          relationship: b.relationship || 'GUARDIAN', phone: parent.phone || '', email: parent.email,
          is_primary: false, is_billing: false,
        })),
      }),
    ])
    // A parent from before home branches existed has none; the first child linked sets it.
    const first = found.find((c) => toAdd.includes(c.id))
    if (!theirs.length && first) await ensureParentHome(parentId, first.centre_id)
    await record(event, {
      action: 'PARENT_CHILDREN_UPDATED', entity: 'User', entityId: parentId,
      entityLabel: parent.full_name,
      after: { linked_child_ids: wanted, removed_count: toRemove.length, added_count: toAdd.length },
    })
  }

  return { ok: true }
})
