import { requireAdmin } from '~~/server/utils/auth'
import { getSettings } from '~~/server/utils/settings'
import { isBlob } from '~~/server/services/storage'

export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const values = await getSettings([
    'photos_enabled', 'fever_threshold', 'attendance_mode', 'centre_name',
  ])
  return {
    ...values,
    // so the screen can explain *why* photos may be unavailable
    storageConnected: isBlob() || !process.env.VERCEL,
    storageKind: isBlob() ? 'Vercel Blob' : (process.env.VERCEL ? 'not connected' : 'local disk'),
  }
})
