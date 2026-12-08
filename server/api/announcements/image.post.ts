import { requireStaff } from '~~/server/utils/auth'
import { storeImage } from '~~/server/services/upload'
import { assertPhotosEnabled } from '~~/server/utils/settings'

/**
 * A picture for a newsletter, uploaded before the newsletter is saved. Until it is
 * attached only its uploader can fetch it (files/[id]); once attached, whoever may read
 * the newsletter may see it.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  await assertPhotosEnabled()
  const parts = await readMultipartFormData(event)
  const file = parts?.find((p) => p.name === 'image' && p.data?.length)
  if (!file) throw createError({ statusCode: 400, message: 'Choose a picture.' })
  const stored = await storeImage(file.data, file.filename || 'newsletter.jpg', actor.id)
  return { id: stored.id }
})
