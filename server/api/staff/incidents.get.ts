import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myClassroomIds } from '~~/server/utils/scope'

/**
 * A teacher sees incidents in their classrooms, involving their children, or that they
 * reported themselves (a playground incident can involve another class). Admins see all.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const mine = await myClassroomIds(actor)
  const incidents = await prisma.incident.findMany({
    where: {
      deleted_at: null,
      ...(mine ? { OR: [
        { classroom_id: { in: mine } },
        { parties: { some: { child: { classroom_id: { in: mine } } } } },
        { reported_by: actor.id },
      ] } : {}),
    }, orderBy: { happened_at: 'desc' }, take: 100,
    include: { classroom: true, parties: { include: { child: true } } },
  })
  return incidents.map((i) => ({
    id: i.id, type: i.type, severity: i.severity, happened_at: i.happened_at,
    location: i.location, description: i.description, action_taken: i.action_taken,
    first_aid: i.first_aid, classroom: i.classroom?.name,
    parties: i.parties.map((p) => ({
      child: p.child.full_name, nickname: p.child.nickname, role: p.role,
      injury: p.injury, reveal: p.reveal_to_others, acknowledged: !!p.acknowledged_at,
    })),
  }))
})
