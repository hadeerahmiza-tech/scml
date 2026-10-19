import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, parentsForChild } from '~~/server/services/notify'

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

  // Name-leak guard: a hidden child's name must not appear in shared text.
  const text = `${b.description} ${b.action_taken || ''}`.toLowerCase()
  const leaked = children.filter((c) => {
    const party = parties.find((p) => Number(p.childId) === c.id)
    if (party?.revealToOthers) return false
    const names = [c.full_name, c.nickname].filter(Boolean).map((n) => String(n).toLowerCase())
    return names.some((n) => n.length > 2 && text.includes(n))
  })
  if (leaked.length) {
    throw createError({
      statusCode: 400,
      message: `The description names ${leaked.map((c) => c.nickname || c.full_name).join(' and ')}, but that child is not revealed to the other family. Write "the other child" instead, or turn on "reveal name" for them.`,
    })
  }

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

  for (const p of incident.parties) {
    await notify(await parentsForChild(p.child_id), {
      title: `Incident report — ${p.child.nickname || p.child.full_name}`,
      body: `${incident.type.toLowerCase()} · ${incident.severity.toLowerCase()}. Please open the app for details.`,
      link: '/parent/incidents', kind: 'URGENT', entity: 'Incident', entityId: incident.id, i18n_key: 'incidents.reportTitle'
    })
  }
  await record(event, {
    action: 'INCIDENT_CREATED', severity: 'WARNING', entity: 'Incident', entityId: incident.id,
    entityLabel: incident.parties.map((p) => p.child.full_name).join(', '),
    after: { type: incident.type, severity: incident.severity, parties: incident.parties.length },
  })
  return { ok: true, id: incident.id }
})
