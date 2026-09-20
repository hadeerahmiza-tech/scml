import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const { partyId } = await readBody(event)
  const kids = await myChildren(actor.id)
  const party = await prisma.incidentParty.findUnique({ where: { id: Number(partyId) }, include: { child: true } })
  if (!party || !kids.some((k) => k!.id === party.child_id))
    throw createError({ statusCode: 403, message: 'That is not your child.' })
  await prisma.incidentParty.update({
    where: { id: party.id }, data: { acknowledged_at: new Date(), acknowledged_by: actor.id },
  })
  await record(event, {
    action: 'INCIDENT_ACKNOWLEDGED', entity: 'Incident', entityId: party.incident_id,
    entityLabel: party.child.full_name,
  })
  return { ok: true }
})
