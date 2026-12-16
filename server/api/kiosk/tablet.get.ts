import { readActor, isAdmin } from '~~/server/utils/auth'
import { readTablet } from '~~/server/utils/kioskTablet'

/**
 * Whether card sign-in is on for this tablet, and whether the person here may switch it.
 * Open without a session: the sign-in page asks, to say "tap your card".
 */
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  return {
    approved: !!(await readTablet(event)),
    canManage: !!actor && isAdmin(actor) && !actor.kiosk,
  }
})
