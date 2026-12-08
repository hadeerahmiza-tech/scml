import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, parentsForChild, adminsFor } from '~~/server/services/notify'
import { assertNoHiddenNames } from '~~/server/services/incidentPrivacy'

/**
 * A biting incident involves two families. Each family may see their own child
 * named, and by default sees the other only as "another child". So the free-text
 * description must not leak a name the reader is not entitled to.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const b = await readBody(event)
  const parties: any[] = b.parties || []
  if (!b.description?.trim()) throw createError({ statusCode: 400, message: 'Describe what happened.' })
  if (!parties.length) throw createError({ statusCode: 400, message: 'Add at least one child involved.' })

  const children = await prisma.child.findMany({
    where: { id: { in: parties.map((p) => Number(p.childId)) } },
  })
  if (children.length !== parties.length) throw createError({ statusCode: 400, message: 'One of those children was not found.' })

  // No text a family reads may name a child hidden from them — in any form.
  assertNoHiddenNames(parties, children, b)

  // The incident belongs to the branch the children are enrolled at. Children from two
  // branches cannot be in one incident — they are never in the same room.
  const centreIds = [...new Set(children.map((c) => c.centre_id))]
  if (centreIds.length > 1)
    throw createError({ statusCode: 400, message: 'Those children are at different branches.' })

  const incident = await prisma.incident.create({
    data: {
      centre_id: centreIds[0],
      type: b.type || 'OTHER', severity: b.severity || 'MINOR',
      happened_at: b.happenedAt ? new Date(b.happenedAt) : new Date(),
      location: b.location || null, description: b.description.trim(),
      action_taken: b.action_taken || null, first_aid: !!b.firstAid,
      classroom_id: b.classroomId ? Number(b.classroomId) : null,
      reported_by: actor.id,
      parties: {
        create: parties.map((p) => ({
          child_id: Number(p.childId), role: p.role || 'AFFECTED',
          injury: p.injury || null, reveal_to_others: !!p.revealToOthers,
        })),
      },
    },
    include: { parties: { include: { child: true } } },
  })

  // Families: each hears about their own child only.
  const parentIds = new Set<number>()
  for (const p of incident.parties) {
    const parents = await parentsForChild(p.child_id)
    parents.forEach((id) => parentIds.add(id))
    await notify(parents, {
      title: `Incident report — ${p.child.nickname || p.child.full_name}`,
      body: `${incident.type.toLowerCase()} · ${incident.severity.toLowerCase()}. Please open the app for details.`,
      link: '/parent/incidents', kind: 'URGENT', entity: 'Incident', entityId: incident.id, i18n_key: 'incidents.reportTitle'
    })
  }
  // Staff: the branch's admins and the teachers of the involved children's classes — no
  // other teacher. Not the person who wrote the report, and not anyone already told above
  // as a parent of one of the children.
  const rooms = [...new Set(incident.parties.map((p) => p.child.classroom_id).filter(Boolean))] as number[]
  const classTeachers = rooms.length
    ? (await prisma.classTeacher.findMany({ where: { classroom_id: { in: rooms } }, select: { user_id: true } })).map((t) => t.user_id)
    : []
  const staffIds = [...new Set([...(await adminsFor(incident.centre_id)), ...classTeachers])]
    .filter((id) => id !== actor.id && !parentIds.has(id))
  if (staffIds.length) {
    const names = incident.parties.map((p) => p.child.nickname || p.child.full_name).join(', ')
    await notify(staffIds, {
      title: `Incident — ${names}`,
      body: `${incident.type.toLowerCase()} · ${incident.severity.toLowerCase()}. Reported by ${actor.full_name}.`,
      link: '/staff/incidents', kind: 'URGENT', entity: 'Incident', entityId: incident.id,
    })
  }

  await record(event, {
    action: 'INCIDENT_CREATED', severity: 'WARNING', entity: 'Incident', entityId: incident.id,
    entityLabel: incident.parties.map((p) => p.child.full_name).join(', '),
    after: { type: incident.type, severity: incident.severity, parties: incident.parties.length },
  })
  return { ok: true, id: incident.id }
})
