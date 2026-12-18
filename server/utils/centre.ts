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
  'ImportBatch', 'FeePlan', 'Invoice', 'Incident', 'Activity', 'DailyMenu', 'OvertimeCharge', 'ActivityPlan',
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
    where: { user_id: userId },
    select: { child: { select: {
      centre_id: true, deleted_at: true,
      invoices: { select: { centre_id: true }, distinct: ['centre_id'] },
    } } },
  })
  // Where each child is enrolled now, plus every branch that billed them: a child who
  // moved branch leaves their invoices, payments and receipts with the branch that issued
  // them, and the family must still be able to see, pay and download those.
  return [...new Set(rows.flatMap((r) => [
    ...(r.child.deleted_at ? [] : [r.child.centre_id]),
    ...r.child.invoices.map((i) => i.centre_id),
  ]))]
}

export async function centresOfStaff(userId: number): Promise<number[]> {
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
    // A parent's own home branch counts too, so a family with no child enrolled yet still
    // has somewhere to register one. A teacher in the parent area keeps their staff
    // memberships out of it, as above.
    const home = actor.role === 'PARENT' ? await centresOfStaff(actor.id) : []
    scope = { kind: 'some', ids: [...new Set([...(await centresOfMyChildren(actor.id)), ...home])] }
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

/**
 * Give a parent their home branch if they have none yet — the branch of whoever first
 * brought them in. Only ever the first one: moving a parent to another branch is a super
 * admin's decision, made on the People screen, never a side effect of linking a child.
 */
export async function ensureParentHome(userId: number, centreId: number) {
  const u = await rawPrisma.user.findUnique({
    where: { id: userId }, select: { role: true, centres: { select: { id: true } } },
  })
  if (!u || u.role !== 'PARENT' || u.centres.length) return
  // Two requests linking the same new parent at once both reach here; the unique index
  // keeps one row and the other has nothing left to do.
  await rawPrisma.userCentre.create({ data: { user_id: userId, centre_id: centreId, is_primary: true } }).catch(() => {})
}

/**
 * Every branch a person belongs to: where they work (or, for a parent, their home
 * branch), plus where their children are enrolled. Read unscoped for the same reason as
 * userInScope.
 */
export async function branchesOfUser(userId: number) {
  const u = await rawPrisma.user.findUnique({
    where: { id: userId },
    select: {
      role: true,
      centres: { select: { centre_id: true } },
      guardianships: { where: { child: { deleted_at: null } }, select: { child: { select: { centre_id: true } } } },
    },
  })
  if (!u) return null
  const ids = [...new Set([...u.centres.map((c) => c.centre_id), ...u.guardianships.map((g) => g.child.centre_id)])]
  return { role: u.role, ids }
}

/**
 * Refuse unless this admin may change this person's account.
 *
 * Seeing someone is not the same as answering for them. A branch admin may change only
 * a person whose every branch is one of theirs: a relief teacher shared with another
 * branch, or a parent with a child at each, is changed by a super admin — otherwise
 * resetting a password or an email from one branch reaches into the other. A super admin
 * is never changed by a branch admin.
 *
 * `allowUnattached` is for linking a brand-new parent who has no child yet, so belongs
 * to no branch at all.
 */
export async function assertManageableUser(
  scope: CentreScope, actor: { role: string }, userId: number,
  opts: { allowUnattached?: boolean } = {},
) {
  const target = await branchesOfUser(userId)
  if (!target) throw createError({ statusCode: 404, message: 'Person not found.' })
  if (scope.kind === 'all' || actor.role === 'SUPER_ADMIN') return target
  if (target.role === 'SUPER_ADMIN')
    throw createError({ statusCode: 403, message: 'Only a super admin can change a super admin.' })
  if (!target.ids.length) {
    if (opts.allowUnattached) return target
    throw createError({ statusCode: 404, message: 'Person not found.' })
  }
  if (!target.ids.some((id) => scope.ids.includes(id)))
    throw createError({ statusCode: 404, message: 'Person not found.' })
  if (!target.ids.every((id) => scope.ids.includes(id)))
    throw createError({
      statusCode: 403,
      message: 'This person also belongs to another branch, so only a super admin can change their account.',
    })
  return target
}

/**
 * The people who belong to these branches and no others — whose activity in the audit
 * log is this branch admin's business even where the entry predates branch tagging.
 * Super admins are never among them: they act for the whole group, whatever branch
 * they happen to be a member of.
 */
export async function usersWithinScope(scope: CentreScope & { kind: 'some' }) {
  const users = await rawPrisma.user.findMany({
    where: {
      role: { not: 'SUPER_ADMIN' },
      OR: [
        { centres: { some: { centre_id: { in: scope.ids } } } },
        { guardianships: { some: { child: { centre_id: { in: scope.ids } } } } },
      ],
    },
    select: {
      id: true,
      centres: { select: { centre_id: true } },
      guardianships: { select: { child: { select: { centre_id: true } } } },
    },
  })
  return users
    .filter((u) => [...u.centres.map((c) => c.centre_id), ...u.guardianships.map((g) => g.child.centre_id)]
      .every((id) => scope.ids.includes(id)))
    .map((u) => u.id)
}
