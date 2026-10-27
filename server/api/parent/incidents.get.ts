import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'

/** A parent sees their own child named, and every other party by name only if revealed. */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildren(actor.id)
  const mine = new Set(kids.map((k) => k!.id))

  const incidents = await prisma.incident.findMany({
    where: { deleted_at: null, parties: { some: { child_id: { in: [...mine] } } } },
    orderBy: { happened_at: 'desc' }, take: 50,
    include: { parties: { include: { child: true } } },
  })

  return incidents.map((i) => ({
    id: i.id, type: i.type, severity: i.severity, happened_at: i.happened_at,
    location: i.location, description: i.description, action_taken: i.action_taken,
    first_aid: i.first_aid,
    myChildren: i.parties.filter((p) => mine.has(p.child_id)).map((p) => ({
      partyId: p.id, name: p.child.nickname || p.child.full_name,
      role: p.role, injury: p.injury, acknowledged: !!p.acknowledged_at,
    })),
    others: i.parties.filter((p) => !mine.has(p.child_id)).map((p) => ({
      // null when hidden: the screen says "another child" in the parent's language.
      name: p.reveal_to_others ? (p.child.nickname || p.child.full_name) : null,
      role: p.role,
    })),
  }))
})
