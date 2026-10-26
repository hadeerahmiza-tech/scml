import { prisma } from './prisma'

const brandSelect = { id: true, name: true, brand_color: true, logo_file_id: true } as const

/**
 * Whose logo and colour this person sees. Staff take their primary branch; a parent takes
 * their (first) child's. A super admin answers for the whole group, so gets the group's
 * own look — null. Sent by both login and /auth/me, so the first screen after signing in
 * is already in the branch's colours.
 */
export async function brandFor(actor: { id: number; role: string }) {
  if (actor.role === 'SUPER_ADMIN') return null
  const centre = actor.role === 'PARENT'
    ? (await prisma.childGuardian.findFirst({
        where: { user_id: actor.id, child: { deleted_at: null } },
        orderBy: { id: 'asc' },
        select: { child: { select: { centre: { select: brandSelect } } } },
      }))?.child.centre
    : (await prisma.userCentre.findFirst({
        where: { user_id: actor.id },
        orderBy: [{ is_primary: 'desc' }, { id: 'asc' }],
        select: { centre: { select: brandSelect } },
      }))?.centre
  if (!centre) return null
  return { centre_id: centre.id, name: centre.name, color: centre.brand_color, logo_file_id: centre.logo_file_id }
}
