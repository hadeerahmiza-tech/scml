/**
 * Shrink a photo in the browser before it is uploaded.
 *
 * Vercel caps a serverless request body at 4.5 MB, and a phone camera routinely
 * produces 3–8 MB. Without this the request is refused by the platform before
 * any of our code runs, which looks like "upload does nothing".
 *
 * Re-encoding through a canvas also drops EXIF, so the GPS coordinates of where
 * the photo was taken never leave the parent's or teacher's device. The server
 * strips EXIF again on arrival — this is the earlier of two passes, not a
 * replacement for it.
 */
const MAX_EDGE = 1600
const QUALITY = 0.85
const TARGET_BYTES = 1_500_000

export const useImagePrep = () => {
  async function prepare(file: File): Promise<File> {
    if (!file.type.startsWith('image/')) return file

    let bitmap: ImageBitmap
    try {
      // 'from-image' applies the EXIF rotation, so portrait photos stay upright
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      return file   // very old browser: send the original and let the server decide
    }

    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const w = Math.round(bitmap.width * scale)
    const h = Math.round(bitmap.height * scale)

    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close?.()

    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', QUALITY))
    if (!blob) return file

    // Never send something larger than what we started with
    if (blob.size >= file.size && file.size < TARGET_BYTES) return file

    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', {
      type: 'image/jpeg',
      lastModified: Date.now(),
    })
  }

  /** Prepare several, reporting progress so the button can say what it is doing. */
  async function prepareAll(files: File[], onProgress?: (done: number, total: number) => void) {
    const out: File[] = []
    for (const [i, f] of files.entries()) {
      out.push(await prepare(f))
      onProgress?.(i + 1, files.length)
    }
    return out
  }

  return { prepare, prepareAll, MAX_EDGE }
}
