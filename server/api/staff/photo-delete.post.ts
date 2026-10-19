import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, assertInScope } from '~~/server/utils/centre'
import { deleteFile } from '~~/server/services/storage'
import { record } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  requireStaff(event)
  const { photoId } = await readBody(event)
  const photo = await prisma.activityPhoto.findUnique({
    where: { id: Number(photoId) }, include: { file: true, activity: true },
  })
  if (!photo) throw createError({ statusCode: 404, message: 'That photo was not found.' })
  // The branch is on the activity, not the photo.
  assertInScope(await resolveScope(event), photo.activity.centre_id)

  await prisma.activityPhoto.delete({ where: { id: photo.id } })
  await deleteFile(photo.file.path, photo.file.url)
  if (photo.file.thumb_path) await deleteFile(photo.file.thumb_path, photo.file.thumb_url)
  await prisma.fileObject.delete({ where: { id: photo.file_id } }).catch(() => {})

  await record(event, {
    action: 'FILE_DELETED', severity: 'NOTICE', entity: 'Activity',
    entityId: photo.activity_id, entityLabel: photo.activity.title,
  })
  return { ok: true }
})
