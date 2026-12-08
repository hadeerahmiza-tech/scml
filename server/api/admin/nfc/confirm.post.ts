import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { getSession, endSession, findCardOwner } from '~~/server/services/nfcAssign'
import { normaliseCardUid } from '~~/server/utils/cardUid'

/** Confirms whatever the poll found — or a manually typed UID — for the active session's target. */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const { uid: rawUid } = await readBody(event)
  const session = await getSession(actor.id)
  if (!session) throw createError({ statusCode: 400, message: 'That assignment has expired. Start again.' })

  // Stored the way a reader sends it, so a number typed as "04:a1:b2" still matches a tap.
  if (!String(rawUid || '').trim()) throw createError({ statusCode: 400, message: 'No card UID given.' })
  const uid = normaliseCardUid(rawUid)
  if (!uid) throw createError({ statusCode: 400, message: 'A card UID is made of the digits 0–9 and letters A–F only.' })

  const owner = await findCardOwner(uid)
  if (owner) throw createError({ statusCode: 409, message: `That card already belongs to ${owner.label} (${owner.type}).` })

  if (session.targetType === 'CHILD') {
    await prisma.child.update({ where: { id: session.targetId }, data: { nfc_uid: uid } })
  } else {
    await prisma.user.update({ where: { id: session.targetId }, data: { nfc_uid: uid } })
  }
  await endSession(actor.id)
  await record(event, {
    action: 'NFC_ASSIGNED', severity: 'WARNING',
    entity: session.targetType === 'CHILD' ? 'Child' : 'User', entityId: session.targetId,
    entityLabel: session.targetLabel, after: { uid },
  })
  return { ok: true, uid }
})
