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

  // Names only, never values. A token set under a slightly different name — a typo,
  // a trailing space — looks identical on the settings page but is invisible to the app.
  const blobVarNames = Object.keys(process.env).filter(k => /BLOB/i.test(k))

  return {
    storage: isBlob() ? 'vercel-blob' : 'local-disk',
    blobTokenPresent: !!process.env.BLOB_READ_WRITE_TOKEN,
    blobVarNames,
    sharpOk, sharpVersion, sharpError,
    node: process.version,
    serverTime: new Date().toISOString(),
    vercelRegion: process.env.VERCEL_REGION ?? null,
    // Which deployment is actually answering: 'production' or 'preview', the commit
    // it was built from, and the project it belongs to.
    vercelEnv: process.env.VERCEL_ENV ?? null,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    repo: process.env.VERCEL_GIT_REPO_SLUG ?? null,
    projectId: process.env.VERCEL_PROJECT_ID?.slice(-6) ?? null,
  }
})
