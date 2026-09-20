import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { getFile } from '~~/server/services/storage'

/**
 * The only way a stored file reaches a browser. The blob URL is never handed out,
 * so a parent cannot follow a link to another family's photo.
 */
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  const id = Number(getRouterParam(event, 'id'))
  const wantThumb = getQuery(event).thumb === '1'

  const file = await prisma.fileObject.findUnique({
    where: { id },
    include: { photos: { include: { tags: true } }, child_photo: true },
  })
  if (!file || file.deleted_at) throw createError({ statusCode: 404, message: 'File not found.' })

  if (actor.role === 'PARENT') {
    const mine = await prisma.childGuardian.findMany({ where: { user_id: actor.id }, select: { child_id: true } })
    const myIds = new Set(mine.map((m) => m.child_id))
    const tagged = file.photos.some((p) => p.tags.some((t) => myIds.has(t.child_id)))
    const isOwnChildPhoto = !!file.child_photo && myIds.has(file.child_photo.id)
    if (!tagged && !isOwnChildPhoto) {
      await record(event, {
        action: 'UNAUTHORISED_FILE_ACCESS', severity: 'CRITICAL', entity: 'FileObject',
        entityId: id, entityLabel: file.original,
      })
      throw createError({ statusCode: 403, message: 'That photo does not include your child.' })
    }
  }

  const useThumb = wantThumb && file.thumb_path
  const key = useThumb ? file.thumb_path! : file.path
  const url = useThumb ? file.thumb_url : file.url

  const bytes = await getFile(key, url)
  setHeader(event, 'Content-Type', file.mime)
  setHeader(event, 'Content-Length', bytes.length)
  setHeader(event, 'Cache-Control', 'private, max-age=3600')
  return bytes
})
