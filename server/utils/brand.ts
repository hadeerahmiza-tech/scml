import { prisma } from './prisma'

const brandSelect = { id: true, name: true, brand_color: true, logo_file_id: true } as const
type CentreBrand = { id: number; name: string; brand_color: string | null; logo_file_id: number | null }
const look = (c: CentreBrand) => ({ centre_id: c.id, name: c.name, color: c.brand_color, logo_file_id: c.logo_file_id })

/**
 * Whose logo and colour this person sees. Sent by both login and /auth/me, so the first
 * screen after signing in is already in the branch's colours.
 *
 * Staff take their primary branch. A super admin answers for the whole group, so gets the
 * group's own look — null.
 *
 * A parent sees their eldest active child's branch first, and `children` carries each
 * active child's branch so the parent screens can switch when another child is chosen.
 * When the eldest leaves, the next eldest leads; a parent with no active child falls back
 * to their home branch.
 */
export async function brandFor(actor: { id: number; role: string }) {
  if (actor.role === 'SUPER_ADMIN') return null

  if (actor.role === 'PARENT') {
    const [links, home] = await Promise.all([
      prisma.childGuardian.findMany({
        where: { user_id: actor.id, child: { deleted_at: null, status: 'ACTIVE' } },
        select: { child: { select: { id: true, dob: true, centre: { select: brandSelect } } } },
      }),
      prisma.userCentre.findFirst({
        where: { user_id: actor.id }, orderBy: [{ is_primary: 'desc' }, { id: 'asc' }],
        select: { centre: { select: brandSelect } },
      }),
    ])
    const kids = [...new Map(links.map((l) => [l.child.id, l.child])).values()]
      .sort((a, b) => +a.dob - +b.dob || a.id - b.id)
    const children = kids.map((k) => ({ child_id: k.id, ...look(k.centre) }))
    const lead = children[0] ?? (home ? look(home.centre) : null)
    return lead ? { ...lead, children } : null
  }

  const staff = await prisma.userCentre.findFirst({
    where: { user_id: actor.id },
    orderBy: [{ is_primary: 'desc' }, { id: 'asc' }],
    select: { centre: { select: brandSelect } },
  })
  return staff ? look(staff.centre) : null
}
