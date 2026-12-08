import { requireStaff } from '~~/server/utils/auth'
import { reentryPolicy } from '~~/server/utils/settings'

/** What the kiosk and register need to offer re-entry: whether it is on, and the reasons. */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  return reentryPolicy()
})
