import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, parentsForChild } from '~~/server/services/notify'
import { assertCheckedInOn } from '~~/server/services/attendance'
import { malaysianDate } from '~~/server/utils/time'
import { assertChildrenInMyRooms } from '~~/server/utils/scope'
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const b = await readBody(event)
  if (!b.childId || !b.domainId || !b.level)
    throw createError({ statusCode: 400, message: 'Choose the child, the domain and the level.' })
  // Progress is recorded by the child's own teachers (or an admin).
  await assertChildrenInMyRooms(actor, [Number(b.childId)])
  const observedOn = b.observedOn ? new Date(b.observedOn) : malaysianDate()
  // Observed means seen here, so the child must have checked in that day.
  await assertCheckedInOn([Number(b.childId)], observedOn)
  const o = await prisma.observation.create({
    data: {
      child_id: Number(b.childId), domain_id: Number(b.domainId), level: b.level,
      note: b.note || null,
      observed_on: observedOn,
      created_by: actor.id,
    },
    include: { child: true, domain: true },
  })
  await notify(await parentsForChild(o.child_id), {
    title: `Progress update for ${o.child.nickname || o.child.full_name}`,
    body: `${o.domain.name_en}: ${o.level.toLowerCase()}`,
    link: '/parent', kind: 'PROGRESS', entity: 'Observation', entityId: o.id,
  })
  await record(event, { action: 'OBSERVATION_CREATED', entity: 'Observation', entityId: o.id, entityLabel: o.child.full_name, after: { domain: o.domain.code, level: o.level } })
  return { ok: true, id: o.id }
})
