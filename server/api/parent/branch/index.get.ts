import { requireParent } from '~~/server/utils/scope'
import { allCentres } from '~~/server/utils/prisma.unscoped'

/**
 * The parent's home branch, and where a child they register now would go: the home
 * branch, or for an account from before home branches existed, their eldest child's.
 */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const db = allCentres('a parent’s home branch is theirs to read whatever their children’s branches are')
  const [home, eldest] = await Promise.all([
    db.userCentre.findFirst({
      where: { user_id: actor.id }, orderBy: [{ is_primary: 'desc' }, { id: 'asc' }],
      select: { centre: { select: { id: true, name: true } } },
    }),
    db.child.findFirst({
      where: { guardians: { some: { user_id: actor.id } }, deleted_at: null, status: 'ACTIVE' },
      orderBy: { dob: 'asc' }, select: { centre: { select: { id: true, name: true } } },
    }),
  ])
  return { home: home?.centre ?? null, registersAt: home?.centre ?? eldest?.centre ?? null }
})
