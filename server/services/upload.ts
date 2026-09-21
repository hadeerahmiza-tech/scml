import sharp from 'sharp'
import { randomBytes } from 'node:crypto'
import { prisma } from '../utils/prisma'
import { putFile } from './storage'

// Vercel refuses a request body over 4.5 MB before this code runs, so keep our
// own ceiling below that and say something useful if it is ever reached.
const MAX = 4 * 1024 * 1024

/** JPEG/PNG/WebP/GIF by magic bytes — never by the filename the browser sent. */
function sniff(b: Buffer): string | null {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg'
  if (b[0] === 0x89 && b.slice(1, 4).toString() === 'PNG') return 'image/png'
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'image/webp'
  if (b.slice(0, 3).toString() === 'GIF') return 'image/gif'
  return null
}

/**
 * Re-encodes every upload. That resizes it, and it also drops EXIF — which for a
 * phone photo of a child means dropping the GPS coordinates of where it was taken.
 */
export async function storeImage(buf: Buffer, originalName: string, userId: number) {
  if (buf.length > MAX) throw createError({
    statusCode: 413,
    message: 'That image is too large to upload. Try taking the photo at a lower resolution.',
  })
  const mime = sniff(buf)
  if (!mime) throw createError({ statusCode: 400, message: 'That file is not an image we can read. Use JPEG, PNG or WebP.' })

  const id = randomBytes(16).toString('hex')
  const name = `photos/${id}.jpg`, thumbName = `photos/${id}_t.jpg`

  let meta: any, full: Buffer, thumb: Buffer
  try {
    const img = sharp(buf, { failOn: 'none' }).rotate()        // honour orientation, then discard it
    meta = await img.metadata()
    full = await img.resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82 }).toBuffer()
    thumb = await sharp(buf, { failOn: 'none' }).rotate()
      .resize({ width: 400, height: 400, fit: 'cover' }).jpeg({ quality: 78 }).toBuffer()
  } catch (e: any) {
    console.error('[upload] image processing failed:', e?.message, e)
    throw createError({
      statusCode: 500,
      message: `Could not process the image: ${e?.message || 'unknown error'}`,
    })
  }

  const [stored, storedThumb] = await Promise.all([
    putFile(name, full, 'image/jpeg'),
    putFile(thumbName, thumb, 'image/jpeg'),
  ])

  return prisma.fileObject.create({
    data: {
      path: stored.key, thumb_path: storedThumb.key,
      url: stored.url, thumb_url: storedThumb.url,
      mime: 'image/jpeg', size: full.length,
      width: meta.width ?? null, height: meta.height ?? null,
      original: originalName?.slice(0, 120) ?? null, uploaded_by: userId,
    },
  })
}
