import { prisma } from '../utils/prisma'
import { today } from '../utils/time'
import { isInScope, type CentreScope } from '../utils/centre'

/**
 * Who a newsletter is for, and who therefore hears about it.
 *
 * Branch targeting is a set rather than a column: a super admin may send to the whole
 * group, to one branch or to several. `is_group_wide` is stored explicitly instead of
 * being inferred from an empty set, so reaching every family can never be the accidental
 * result of a failed insert.
 *
 * This lives in one place because the create and the approve paths both need it and
 * previously each carried its own copy — which had drifted into only honouring
 * CLASSROOM, quietly sending everything else to every guardian in the system.
 */

export type Targeting = { isGroupWide: boolean; centreIds: number[] }

/** Decide and validate the branches a newsletter is aimed at. */
export function resolveTargeting(body: any, scope: CentreScope): Targeting {
  if (body.groupWide) {
    if (scope.kind !== 'all')
      throw createError({ statusCode: 403, message: 'Only a super admin can send to every branch.' })
    return { isGroupWide: true, centreIds: [] }
  }

  const asked = Array.isArray(body.centreIds) ? body.centreIds.map(Number).filter(Boolean) : []
  // Unstated means "mine" — which for a single-branch admin is the only sensible reading,
  // and for someone covering several means all of theirs unless they narrow it.
  const ids = [...new Set(asked.length ? asked : scope.kind === 'some' ? scope.ids : [])]

  if (!ids.length)
    throw createError({
      statusCode: 400,
      message: scope.kind === 'all'
        // Deliberately not defaulted for a super admin: reaching every family at every
        // branch should be a choice, never what happens when the field is left blank.
        ? 'Choose which branches this is for, or send it to the whole group.'
        : 'Choose at least one branch to send this to.',
    })
  for (const id of ids)
    if (!isInScope(scope, id))
      throw createError({ statusCode: 403, message: 'That branch is not one of yours.' })

  return { isGroupWide: false, centreIds: ids }
}

type Aimed = {
  audience: string
  program?: string | null
  classroom_id?: number | null
  is_group_wide: boolean
  centreIds: number[]
}

/**
 * The parents to notify: guardians who have a login, for children matching both the
 * branch targeting and the audience.
 *
 * `Audience.CHILD` exists in the enum but `Announcement` carries no child_id, so there is
 * nothing to aim it with; it is treated as the whole branch, as it always has been.
 */
export async function audienceTargets(a: Aimed) {
  const where: any = { deleted_at: null, status: { not: 'PENDING' } }
  if (!a.is_group_wide) where.centre_id = { in: a.centreIds }
  if (a.audience === 'CLASSROOM' && a.classroom_id) where.classroom_id = a.classroom_id
  else if (a.audience === 'PROGRAM' && a.program) where.program = a.program

  const children = await prisma.child.findMany({ where, select: { id: true } })
  if (!children.length) return []

  const gs = await prisma.childGuardian.findMany({
    where: { child_id: { in: children.map((c) => c.id) }, user_id: { not: null } },
    select: { user_id: true },
  })
  return [...new Set(gs.map((g) => g.user_id!))]
}

/**
 * A branch admin approves or deletes only what is aimed wholly at branches they cover;
 * anything that also reaches another branch, or the whole group, is a super admin's.
 */
export function canApprove(a: { is_group_wide: boolean; centreIds: number[] }, scope: CentreScope) {
  if (scope.kind === 'all') return true
  if (a.is_group_wide) return false
  return a.centreIds.length > 0 && a.centreIds.every((id) => scope.ids.includes(id))
}

/**
 * The newsletters a parent may read, given their children: published, aimed at a branch
 * one of them attends (or the whole group), at their programme or classroom (or everyone),
 * and running today. Shared by the news list and the unread badge, which used to differ —
 * the badge counted every branch's newsletters and so never cleared.
 *
 * Dates compare against today in Malaysia, as dates: a newsletter ending today still
 * shows today. A child with no programme yet simply matches no programme-aimed post.
 */
export function parentAnnouncementWhere(kids: { centre_id: number; program: string | null; classroom_id: number | null }[]) {
  const day = today()
  const programs = [...new Set(kids.map((k) => k.program).filter(Boolean))] as any[]
  const rooms = [...new Set(kids.map((k) => k.classroom_id).filter(Boolean))] as number[]
  return {
    status: 'PUBLISHED' as const,
    AND: [
      { OR: [{ is_group_wide: true }, { centres: { some: { centre_id: { in: [...new Set(kids.map((k) => k.centre_id))] } } } }] },
      { OR: [{ audience: 'ALL' as const }, { audience: 'PROGRAM' as const, program: { in: programs } }, { audience: 'CLASSROOM' as const, classroom_id: { in: rooms } }] },
      { OR: [{ starts_on: null }, { starts_on: { lte: day } }] },
      { OR: [{ ends_on: null }, { ends_on: { gte: day } }] },
    ],
  }
}

/** canApprove as a `where`, for counting what is waiting for this admin. Same rule. */
export function approvableWhere(scope: CentreScope) {
  if (scope.kind === 'all') return {}
  return { is_group_wide: false, centres: { some: {}, every: { centre_id: { in: scope.ids } } } }
}

/**
 * The days a newsletter shows to parents. The last day is required, so old news (a family
 * day that has been and gone) cannot stay on the parents' screens; the first day defaults
 * to today. Both are calendar dates in Malaysia, and the last day is shown in full.
 */
export function runDates(startsOn: unknown, endsOn: unknown) {
  const parse = (v: unknown, what: string) => {
    if (v == null || v === '') return null
    const s = String(v).slice(0, 10)
    const d = new Date(s + 'T00:00:00Z')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()))
      throw createError({ statusCode: 400, message: `${what} could not be read.` })
    return d
  }
  const starts = parse(startsOn, 'The first day')
  const ends = parse(endsOn, 'The last day')
  if (!ends) throw createError({ statusCode: 400, message: 'Choose the last day this newsletter shows, so old news does not stay up.' })
  if (ends < today()) throw createError({ statusCode: 400, message: 'The last day has already passed. Choose today or later.' })
  if (starts && ends < starts) throw createError({ statusCode: 400, message: 'The last day is before the first day.' })
  return { starts_on: starts, ends_on: ends }
}

/**
 * The picture to attach, or null to have none. A newly chosen one must be a picture this
 * person uploaded and not already in use elsewhere; the one a newsletter already has is
 * kept as is (an admin editing a teacher's newsletter did not upload its picture).
 */
export async function attachableImage(fileId: unknown, actorId: number, current: number | null = null) {
  if (fileId == null || fileId === '') return null
  const id = Number(fileId)
  if (id === current) return id
  if (!Number.isInteger(id) || id <= 0)
    throw createError({ statusCode: 400, message: 'That picture could not be attached. Upload it again.' })
  const f = await prisma.fileObject.findUnique({
    where: { id },
    include: { announcement: true, child_photo: true, centre_logo: true, photos: true, obsPhotos: true },
  })
  if (!f || f.deleted_at || f.uploaded_by !== actorId || f.announcement || f.child_photo || f.centre_logo
      || f.photos.length || f.obsPhotos.length)
    throw createError({ statusCode: 400, message: 'That picture could not be attached. Upload it again.' })
  return id
}

/** Branch targeting of a stored announcement, for the helpers above. */
export function targetingOf(a: { is_group_wide: boolean; centres?: { centre_id: number }[] }) {
  return { is_group_wide: a.is_group_wide, centreIds: (a.centres ?? []).map((c) => c.centre_id) }
}
