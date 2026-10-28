import { requireAdmin, isSuperAdmin } from '~~/server/utils/auth'
import { allCentres } from '~~/server/utils/prisma.unscoped'
import { resolveScope } from '~~/server/utils/centre'

/**
 * Admin only — requests for a child to move branch. A super admin sees every one and
 * decides them; a branch admin sees those to or from their own branches, so both the
 * branch asking and the branch the child is leaving know what is happening.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const scope = await resolveScope(event)
  const db = allCentres('a request involves two branches; it is filtered to the viewer’s below')
  const mine = scope.kind === 'all' ? {} : {
    OR: [{ from_centre_id: { in: scope.ids } }, { to_centre_id: { in: scope.ids } }],
  }
  const include = {
    child: { select: { id: true, student_id: true, full_name: true, nickname: true } },
    classroom: { select: { name: true } },
    from_centre: { select: { name: true } },
    to_centre: { select: { name: true } },
  }
  const [pending, decided] = await Promise.all([
    db.transferRequest.findMany({ where: { ...mine, status: 'PENDING' }, orderBy: { id: 'asc' }, include }),
    db.transferRequest.findMany({ where: { ...mine, status: { not: 'PENDING' } }, orderBy: { decided_at: 'desc' }, take: 10, include }),
  ])
  const people = await db.user.findMany({
    where: { id: { in: [...pending, ...decided].flatMap((r) => [r.requested_by, r.decided_by]).filter(Boolean) as number[] } },
    select: { id: true, full_name: true },
  })
  const name = (id: number | null) => (id ? people.find((p) => p.id === id)?.full_name ?? null : null)
  const row = (r: (typeof pending)[number]) => ({
    id: r.id, status: r.status, created_at: r.created_at, note: r.note,
    child: r.child, from: r.from_centre.name, to: r.to_centre.name, classroom: r.classroom.name,
    requested_by: name(r.requested_by), decided_by: name(r.decided_by),
    decided_at: r.decided_at, decision_note: r.decision_note,
  })
  return { pending: pending.map(row), decided: decided.map(row), can_decide: isSuperAdmin(actor) }
})
