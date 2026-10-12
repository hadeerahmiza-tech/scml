import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises'
import { join, dirname } from 'node:path'

/**
 * One storage seam with two drivers.
 *
 *   blob  — Vercel Blob, used whenever BLOB_READ_WRITE_TOKEN is present.
 *   local — the filesystem, for development.
 *
 * Vercel's filesystem is read-only apart from /tmp and is wiped between
 * invocations, so anything written locally would silently vanish in production.
 * Picking the driver from the token means the same code works in both places.
 *
 * Blobs are stored with `access: 'private'`, so the store must be a private one
 * (Vercel's default for new stores). A blob URL cannot be opened by a browser at
 * all; reads go through the authenticated `get()` below. `/api/files/:id` checks
 * the viewer and streams the bytes itself, so a leaked URL grants nothing — the
 * children's photos are never one guessed link away.
 */
export type StoredFile = { key: string; url: string | null; size: number }

const LOCAL_DIR = join(process.cwd(), 'storage', 'uploads')
export const isBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN
const onVercel = () => !!process.env.VERCEL

/**
 * On Vercel the filesystem is read-only apart from /tmp and is wiped between
 * invocations, so the local driver cannot work there. Failing loudly with the
 * actual remedy beats an ENOENT that looks like a bug in the upload code.
 */
function assertStorageUsable() {
  if (!isBlob() && onVercel()) {
    throw createError({
      statusCode: 503,
      message: 'File storage is not connected. An admin needs to connect a Vercel Blob '
             + 'store to this project (Storage → Blob → Connect Project), choose the '
             + 'Production environment, then redeploy.',
    })
  }
}

export async function putFile(key: string, data: Buffer, contentType: string): Promise<StoredFile> {
  assertStorageUsable()
  if (isBlob()) {
    try {
      const { put } = await import('@vercel/blob')
      const res = await put(key, data, {
        access: 'private',
        contentType,
        addRandomSuffix: false,
        allowOverwrite: true,     // keys are random, but re-running a write must not 409
        token: process.env.BLOB_READ_WRITE_TOKEN,
      })
      return { key, url: res.url, size: data.length }
    } catch (e: any) {
      // Surface the real reason instead of a blank 500 — almost always a token
      // that is missing, scoped to a different store, or not yet redeployed.
      console.error('[storage] blob upload failed:', e?.message, e)
      throw createError({
        statusCode: 500,
        message: `Could not save the file to storage: ${e?.message || 'unknown error'}`,
      })
    }
  }
  // keys carry a prefix such as "photos/" or "imports/", so make the nested path
  const dest = join(LOCAL_DIR, key)
  await mkdir(dirname(dest), { recursive: true })
  await writeFile(dest, data)
  return { key, url: null, size: data.length }
}

export async function getFile(key: string, url?: string | null): Promise<Buffer> {
  assertStorageUsable()
  if (isBlob()) {
    // A private blob needs the token, so a plain fetch of the URL would 401. The key
    // doubles as the blob's pathname (writes set addRandomSuffix: false), which keeps
    // reads working for any row stored without a URL.
    const { get } = await import('@vercel/blob')
    const res = await get(url || key, {
      access: 'private',
      token: process.env.BLOB_READ_WRITE_TOKEN,
    })
    if (!res || res.statusCode !== 200) {
      throw createError({ statusCode: 404, message: 'File not found in storage.' })
    }
    return Buffer.from(await new Response(res.stream).arrayBuffer())
  }
  return readFile(join(LOCAL_DIR, key))
}

export async function deleteFile(key: string, url?: string | null) {
  try {
    if (isBlob()) {
      if (!url) return
      const { del } = await import('@vercel/blob')
      await del(url, { token: process.env.BLOB_READ_WRITE_TOKEN })
      return
    }
    await unlink(join(LOCAL_DIR, key))
  } catch {
    // a missing file is not worth failing the caller's request over
  }
}
