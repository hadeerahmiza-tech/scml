import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { storeImage } from '~~/server/services/upload'
import { deleteFile } from '~~/server/services/storage'
import { record } from '~~/server/utils/audit'
import { assertPhotosEnabled } from '~~/server/utils/settings'

/** One profile photo per child. Replacing it removes the old file. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  await assertPhotosEnabled()
  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, message: 'No photo was received.' })

  const childId = Number(parts.find((p) => p.name === 'childId')?.data.toString())
  const file = parts.find((p) => p.name === 'photo' && p.data?.length)
  if (!childId) throw createError({ statusCode: 400, message: 'Choose a child.' })
  if (!file) throw createError({ statusCode: 400, message: 'Choose a photo.' })

  const child = await prisma.child.findUnique({
    where: { id: childId }, include: { photo: true },
  })
  if (!child || child.deleted_at) throw createError({ statusCode: 404, message: 'Child not found.' })
  if (!child.photo_consent)
    throw createError({
      statusCode: 400,
      message: `${child.full_name} has no photo consent on file. Turn on photo consent before adding a profile photo.`,
    })

  const stored = await storeImage(file.data, file.filename || 'profile.jpg', actor.id)
  const previous = child.photo

  await prisma.child.update({ where: { id: childId }, data: { photo_file_id: stored.id } })

  if (previous) {
    await deleteFile(previous.path, previous.url)
    if (previous.thumb_path) await deleteFile(previous.thumb_path, previous.thumb_url)
    await prisma.fileObject.delete({ where: { id: previous.id } }).catch(() => {})
  }

  await record(event, {
    action: 'CHILD_PHOTO_SET', entity: 'Child', entityId: childId,
    entityLabel: child.full_name, after: { file_id: stored.id, replaced: !!previous },
  })
  return { ok: true, fileId: stored.id }
})
