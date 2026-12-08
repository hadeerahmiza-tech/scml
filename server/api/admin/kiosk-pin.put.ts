import { requireSuperAdmin } from '~~/server/utils/auth'
import { record } from '~~/server/utils/audit'
import { setKioskPin } from '~~/server/utils/kioskPin'

/** Set or clear the kiosk exit PIN. Group-wide, so a super admin sets it, like other policy. */
export default defineEventHandler(async (event) => {
  requireSuperAdmin(event)
  const { pin } = (await readBody(event).catch(() => null)) || {}
  const p = String(pin ?? '').trim()
  if (p && !/^\d{4,8}$/.test(p))
    throw createError({ statusCode: 400, message: 'The kiosk PIN is 4 to 8 digits.' })
  await setKioskPin(p || null)
  // Never the PIN itself, in the log or anywhere else.
  await record(event, {
    action: 'KIOSK_PIN_CHANGED', severity: 'WARNING', entity: 'Setting', entityLabel: 'kiosk_exit_pin',
    after: { set: !!p },
  })
  return { ok: true, kiosk_pin_set: !!p }
})
