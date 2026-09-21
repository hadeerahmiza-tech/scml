import { requireAdmin } from '~~/server/utils/auth'
import { isBlob } from '~~/server/services/storage'

/** A quick read on whether the deployment is wired up. Admin only, reveals no secrets. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  let sharpOk = false, sharpVersion = null, sharpError = null
  try {
    const sharp = (await import('sharp')).default
    sharpVersion = sharp.versions?.vips ?? 'unknown'
    await sharp({ create: { width: 8, height: 8, channels: 3, background: '#fff' } }).jpeg().toBuffer()
    sharpOk = true
  } catch (e: any) { sharpError = e?.message || String(e) }

  return {
    storage: isBlob() ? 'vercel-blob' : 'local-disk',
    blobTokenPresent: !!process.env.BLOB_READ_WRITE_TOKEN,
    sharpOk, sharpVersion, sharpError,
    node: process.version,
    serverTime: new Date().toISOString(),
    vercelRegion: process.env.VERCEL_REGION ?? null,
  }
})
