import { requireStaff } from '~~/server/utils/auth'
import { handleScan, today, notifySentHomeWithFever } from '~~/server/services/attendance'
import { childTopName } from '~~/utils/name'
import { record } from '~~/server/utils/audit'
import { prisma } from '~~/server/utils/prisma'
import { assertMayCollect } from '~~/server/utils/collector'

/**
 * A child's reading came in at or above the fever threshold, and a member of staff
 * answers the kiosk's fever pop-up:
 *
 *  - ALLOW      the child stays. Their call, recorded under their name in the audit log.
 *  - SEND_HOME  the child goes home now with the person named, which is a check-out like
 *               any other (the collector rules apply, the parents are notified).
 *
 * Either way the question is closed for that reading. A later fever asks again
 * (recordTemperature clears the decision).
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const body = (await readBody(event).catch(() => null)) || {}
  const decision = String(body.decision || '')
  if (!['ALLOW', 'SEND_HOME'].includes(decision))
    throw createError({ statusCode: 400, message: 'Choose whether the child stays or goes home.' })

  const id = Number(body.attendanceId)
  // Scoped: a check-in at another branch is simply not found.
  const att = Number.isInteger(id) && id > 0
    ? await prisma.attendance.findUnique({
        where: { id },
        include: {
          child: { include: { guardians: true, pickups: true } },
          temperatures: { orderBy: { id: 'desc' }, take: 1 },
        },
      })
    : null
  if (!att || +att.date !== +today())
    throw createError({ statusCode: 404, message: 'That check-in was not found.' })

  const name = att.child.nickname || att.child.full_name
  const reading = att.temperatures[0]
  if (!reading?.is_fever)
    throw createError({ statusCode: 400, message: `${name} has no fever recorded.` })
  if (att.check_out_at)
    throw createError({ statusCode: 409, message: `${name} has already gone home.` })
  if (att.fever_decision)
    throw createError({ statusCode: 409, message: `Someone has already decided about ${name}.` })

  const celsius = Number(reading.celsius)

  if (decision === 'ALLOW') {
    // Guarded on the decision still being open, so two tablets cannot both answer.
    const done = await prisma.attendance.updateMany({
      where: { id: att.id, fever_decision: null },
      data: { fever_decision: 'ALLOWED', fever_decided_by: actor.id, fever_decided_at: new Date() },
    })
    if (!done.count) throw createError({ statusCode: 409, message: `Someone has already decided about ${name}.` })
    await record(event, {
      action: 'FEVER_ALLOWED', severity: 'WARNING', entity: 'Attendance', entityId: att.id,
      entityLabel: att.child.full_name, centreId: att.centre_id, after: { celsius },
    })
    return { ok: true, decision: 'ALLOWED' }
  }

  const who = String(body.pickedUpBy || '').trim()
  if (!who) throw createError({ statusCode: 400, message: 'Record who is collecting the child.' })
  const listed = assertMayCollect(att.child, who)

  const done = await prisma.attendance.updateMany({
    where: { id: att.id, fever_decision: null },
    data: { fever_decision: 'SENT_HOME', fever_decided_by: actor.id, fever_decided_at: new Date() },
  })
  if (!done.count) throw createError({ statusCode: 409, message: `Someone has already decided about ${name}.` })
  try {
    // The parents get the fever message below instead of the usual "picked up" one.
    await handleScan({ childId: att.child_id, method: 'MANUAL', userId: actor.id, pickedUpBy: who, notifyParents: false })
  } catch (e) {
    // Not checked out after all: leave the question open rather than "sent home".
    await prisma.attendance.update({
      where: { id: att.id },
      data: { fever_decision: null, fever_decided_by: null, fever_decided_at: null },
    })
    throw e
  }
  notifySentHomeWithFever(att.child_id, childTopName(att.child), celsius, who).catch(() => {})
  await record(event, {
    action: 'FEVER_SENT_HOME', severity: 'WARNING', entity: 'Attendance', entityId: att.id,
    entityLabel: att.child.full_name, centreId: att.centre_id,
    after: { celsius, picked_up_by: who, on_pickup_list: listed },
  })
  return { ok: true, decision: 'SENT_HOME' }
})
