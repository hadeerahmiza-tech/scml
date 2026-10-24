import type { H3Event } from 'h3'
import { readActor } from './auth'
import { rawPrisma } from './prisma.unscoped'

/**
 * Which branches the current request is allowed to touch.
 *
 * `all` is a super admin, or a device scoped by its own branch having already narrowed
 * things. `some` with an empty list sees nothing, which is the safe answer for a staff
 * account nobody has assigned to a branch yet.
 */
export type CentreScope = { kind: 'all' } | { kind: 'some'; ids: number[] }

/**
 * The models that carry `centre_id` and are therefore filtered automatically.
 * Keyed by Prisma's model name. Anything hanging off a child or classroom derives its
 * branch through that parent and is deliberately absent.
 */
export const SCOPED_MODELS = new Set([
  'Child', 'Classroom', 'Attendance', 'Device',
  'ImportBatch', 'FeePlan', 'Invoice', 'Incident', 'Activity', 'DailyMenu',
])

/** Set explicitly where the branch comes from something other than a signed-in person. */
export function setScope(event: H3Event, scope: CentreScope) {
  event.context.centreScope = scope
}

export function peekScope(event: H3Event): CentreScope | undefined {
  return event.context.centreScope
}

/**
 * A parent's branches are their children's, derived rather than stored, so nothing falls
 * out of step when a child moves. Read on the raw client: `Child` is itself filtered, so
 * going through the wrapped client here would recurse.
 */
async function centresOfMyChildren(userId: number): Promise<number[]> {
  const rows = await rawPrisma.childGuardian.findMany({
    where: { user_id: userId, child: { deleted_at: null } },
    select: { child: { select: { centre_id: true } } },
  })
  return [...new Set(rows.map((r) => r.child.centre_id))]
}

async function centresOfStaff(userId: number): Promise<number[]> {
  const rows = await rawPrisma.userCentre.findMany({
    where: { user_id: userId },
    select: { centre_id: true },
  })
  return rows.map((r) => r.centre_id)
}

/**
 * Resolve once per request and cache on the event.
 *
 * Staff and parent scopes are kept apart on purpose. Someone can be both — a teacher
 * whose own child attends the centre — and if the two were merged, a teacher whose child
 * is enrolled at the other branch would start seeing that branch's children on staff
 * screens. Which hat they are wearing is taken from the path: the parent area derives
 * branches from their children, everything else from their staff memberships.
 */
export async function resolveScope(event: H3Event): Promise<CentreScope> {
  const cached = event.context.centreScope as CentreScope | undefined
  if (cached) return cached

  const actor = readActor(event)
  if (!actor)
    throw new Error(
      'A branch-scoped query ran with nobody signed in and no branch set. ' +
      'If this is deliberately cross-branch, use allCentres(reason) from prisma.unscoped.',
    )

  let scope: CentreScope
  if (actor.role === 'SUPER_ADMIN') {
    scope = { kind: 'all' }
  } else if (event.path?.startsWith('/api/parent') || actor.role === 'PARENT') {
    scope = { kind: 'some', ids: await centresOfMyChildren(actor.id) }
  } else {
    scope = { kind: 'some', ids: await centresOfStaff(actor.id) }
  }

  event.context.centreScope = scope
  return scope
}

/**
 * A `where` fragment confining a branch-carrying relation to this request's branches.
 *
 * For the queries the client extension cannot reach: it only sees the top-level
 * operation, so a query that starts on an unscoped model — a payment, a memo, a
 * guardian — and reaches a child or an invoice through `include` is filtered here or not
 * at all. Spread it into the relation's own `where`:
 *
 *     where: { deleted_at: null, child: { ...centreWhere(scope) } }
 */
export function centreWhere(scope: CentreScope) {
  return scope.kind === 'all' ? {} : { centre_id: { in: scope.ids } }
}

/**
 * Which newsletters these branches may read. Announcement carries no centre_id — it is
 * targeted through a set of branches, or marked group-wide — so the filter is a shape the
 * client cannot infer. Returns `{}` for a super admin, and is spread into a
 * `prisma.announcement` where alongside whatever else that query asks for.
 *
 * Shared rather than written out at each site: the same predicate has to hold for the
 * newsletter list and the unread badge, and two copies drift. Approving is deliberately
 * not this rule — see canApprove, where a group-wide newsletter is a super admin's alone.
 */
export function announcementWhere(scope: CentreScope) {
  if (scope.kind === 'all') return {}
  return { OR: [{ is_group_wide: true }, { centres: { some: { centre_id: { in: scope.ids } } } }] }
}

/** The single branch a write belongs to, or null when that is ambiguous. */
export function singleCentre(scope: CentreScope): number | null {
  return scope.kind === 'some' && scope.ids.length === 1 ? scope.ids[0] : null
}

export function isInScope(scope: CentreScope, centreId: number): boolean {
  return scope.kind === 'all' || scope.ids.includes(centreId)
}

/** Refuse to act on a branch this request has no business in. */
export function assertInScope(scope: CentreScope, centreId: number) {
  if (!isInScope(scope, centreId))
    throw createError({ statusCode: 403, message: 'That belongs to another branch.' })
}

/**
 * Whether a person is reachable from this request's branches — through a staff membership
 * of one, or by being the guardian of a child enrolled at one.
 *
 * `User` is group-level and carries no centre_id, so nothing narrows it automatically;
 * every screen that takes a user id has to ask. Read unscoped on purpose: the question is
 * which branches they belong to, which cannot be answered by a query already filtered to
 * the branches we are asking about.
 */
export async function userInScope(scope: CentreScope, userId: number) {
  if (scope.kind === 'all') return true
  const u = await rawPrisma.user.findUnique({
    where: { id: userId },
    select: {
      centres: { select: { centre_id: true } },
      guardianships: { select: { child: { select: { centre_id: true } } } },
    },
  })
  if (!u) return false
  return u.centres.some((c) => scope.ids.includes(c.centre_id))
    || u.guardianships.some((g) => scope.ids.includes(g.child.centre_id))
}

export async function assertUserInScope(scope: CentreScope, userId: number) {
  if (!(await userInScope(scope, userId)))
    throw createError({ statusCode: 404, message: 'Person not found.' })
}
