import { requireAdmin } from '~~/server/utils/auth'
import { endSession } from '~~/server/services/nfcAssign'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  await endSession()
  return { ok: true }
})
