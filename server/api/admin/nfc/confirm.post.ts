import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { getSession, endSession, findCardOwner } from '~~/server/services/nfcAssign'

/** Confirms whatever the poll found — or a manually typed UID — for the active session's target. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const { uid: rawUid } = await readBody(event)
  const session = await getSession()
  if (!session) throw createError({ statusCode: 400, message: 'That assignment has expired. Start again.' })

  const uid = String(rawUid || '').toUpperCase().trim()
  if (!uid) throw createError({ statusCode: 400, message: 'No card UID given.' })

  const owner = await findCardOwner(uid)
  if (owner) throw createError({ statusCode: 409, message: `That card already belongs to ${owner.label} (${owner.type}).` })

  if (session.targetType === 'CHILD') {
    await prisma.child.update({ where: { id: session.targetId }, data: { nfc_uid: uid } })
  } else {
    await prisma.user.update({ where: { id: session.targetId }, data: { nfc_uid: uid } })
  }
  await endSession()
  await record(event, {
    action: 'NFC_ASSIGNED', severity: 'WARNING',
    entity: session.targetType === 'CHILD' ? 'Child' : 'User', entityId: session.targetId,
    entityLabel: session.targetLabel, after: { uid },
  })
  return { ok: true, uid }
})
