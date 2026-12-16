import { requireSuperAdmin } from '~~/server/utils/auth'
import { record } from '~~/server/utils/audit'
import { resetTablets } from '~~/server/utils/kioskTablet'

/** Turn card sign-in off on every tablet (a lost tablet, a staff change). */
export default defineEventHandler(async (event) => {
  const actor = requireSuperAdmin(event)
  if (actor.kiosk) throw createError({ statusCode: 403, message: 'Sign in with your password to change this.' })
  await resetTablets()
  await record(event, {
    action: 'KIOSK_TABLETS_RESET', severity: 'WARNING', entity: 'Setting', entityLabel: 'card sign-in tablets',
  })
  return { ok: true }
})
