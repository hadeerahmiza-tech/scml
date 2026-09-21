import { requireAdmin } from '~~/server/utils/auth'
import { getSession, pollCandidate, findCardOwner } from '~~/server/services/nfcAssign'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const session = await getSession()
  if (!session) return { status: 'expired' }

  const uid = await pollCandidate(session)
  if (!uid) return { status: 'waiting', session }

  const owner = await findCardOwner(uid)
  if (owner) return { status: 'conflict', uid, owner, session }

  return { status: 'found', uid, session }
})
