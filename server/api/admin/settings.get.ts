import { requireAdmin } from '~~/server/utils/auth'
import { getSettings } from '~~/server/utils/settings'
import { isBlob } from '~~/server/services/storage'
import { kioskPinHash } from '~~/server/utils/kioskPin'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const values = await getSettings([
    'photos_enabled', 'fever_threshold', 'attendance_mode', 'group_name',
    'reentry_enabled', 'reentry_reasons',
  ])
  return {
    ...values,
    // Whether one is set — never the PIN or its hash.
    kiosk_pin_set: !!(await kioskPinHash()),
    // so the screen can explain *why* photos may be unavailable
    storageConnected: isBlob() || !process.env.VERCEL,
    storageKind: isBlob() ? 'Vercel Blob' : (process.env.VERCEL ? 'not connected' : 'local disk'),
  }
})
