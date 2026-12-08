import { requireStaff } from '~~/server/utils/auth'
import { record } from '~~/server/utils/audit'
import { checkKioskPin } from '~~/server/utils/kioskPin'

/** Check the PIN typed to leave the check-in screen. */
export default defineEventHandler(async (event) => {
  requireStaff(event)
  const { pin } = (await readBody(event).catch(() => null)) || {}
  const res = await checkKioskPin(String(pin ?? ''))
  if (res.lockedNow) {
    await record(event, {
      action: 'KIOSK_PIN_LOCKED', severity: 'WARNING', entity: 'Setting', entityLabel: 'kiosk_exit_pin',
      after: { reason: 'too many wrong PINs' },
    })
  }
  if (!res.ok) throw createError({ statusCode: 403, message: 'That PIN is not right.' })
  return { ok: true }
})
