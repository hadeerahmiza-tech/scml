import { requireAdmin } from '~~/server/utils/auth'
import { endSession } from '~~/server/services/nfcAssign'
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  await endSession(actor.id)
  return { ok: true }
})
