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
 * Note that blobs are stored with `access: 'public'`, but the URL is never given
 * to a browser: `/api/files/:id` checks the viewer first and streams the bytes
 * itself. The unguessable URL stays server-side.
 */
export type StoredFile = { key: string; url: string | null; size: number }

const LOCAL_DIR = join(process.cwd(), 'storage', 'uploads')
export const isBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN

export async function putFile(key: string, data: Buffer, contentType: string): Promise<StoredFile> {
  if (isBlob()) {
    const { put } = await import('@vercel/blob')
    const res = await put(key, data, {
      access: 'public',
      contentType,
      addRandomSuffix: false,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    })
    return { key, url: res.url, size: data.length }
  }
  // keys carry a prefix such as "photos/" or "imports/", so make the nested path
  const dest = join(LOCAL_DIR, key)
  await mkdir(dirname(dest), { recursive: true })
  await writeFile(dest, data)
  return { key, url: null, size: data.length }
}

export async function getFile(key: string, url?: string | null): Promise<Buffer> {
  if (isBlob()) {
    if (!url) throw createError({ statusCode: 404, message: 'File has no stored location.' })
    const res = await fetch(url)
    if (!res.ok) throw createError({ statusCode: 404, message: 'File not found in storage.' })
    return Buffer.from(await res.arrayBuffer())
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
