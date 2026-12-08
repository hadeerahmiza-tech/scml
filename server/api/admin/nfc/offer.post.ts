import { requireAdmin } from '~~/server/utils/auth'
import { getSession, findCardOwner } from '~~/server/services/nfcAssign'
import { normaliseCardUid } from '~~/server/utils/cardUid'

/**
 * A card tapped on the reader of the tablet the admin is assigning from. The tap never
 * reaches attendance: it only answers whether this card is free to assign. Saving it is
 * still confirm.post, after the admin has seen the number.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const session = await getSession(actor.id)
  if (!session) return { status: 'expired' }

  const uid = normaliseCardUid((await readBody(event))?.uid)
  if (!uid) throw createError({ statusCode: 400, message: 'No card UID given.' })

  const owner = await findCardOwner(uid)
  if (owner) return { status: 'conflict', uid, owner, session }
  return { status: 'found', uid, session }
})
