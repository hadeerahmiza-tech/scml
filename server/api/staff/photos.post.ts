import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { storeImage } from '~~/server/services/upload'
import { record } from '~~/server/utils/audit'
import { assertPhotosEnabled } from '~~/server/utils/settings'
import { notify, parentsForChild } from '~~/server/services/notify'

const MAX_PER_ACTIVITY = 3

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  await assertPhotosEnabled()
  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, message: 'No photo was received.' })

  const activityId = Number(parts.find((p) => p.name === 'activityId')?.data.toString())
  const files = parts.filter((p) => p.name === 'photos' && p.data?.length)
  if (!activityId) throw createError({ statusCode: 400, message: 'Choose which activity these photos belong to.' })
  if (!files.length) throw createError({ statusCode: 400, message: 'Choose at least one photo.' })
  if (files.length > MAX_PER_ACTIVITY)
    throw createError({ statusCode: 400, message: `Up to ${MAX_PER_ACTIVITY} photos per activity.` })

  const activity = await prisma.activity.findUnique({
    where: { id: activityId },
    include: { participants: { include: { child: true } }, _count: { select: { photos: true } } },
  })
  if (!activity) throw createError({ statusCode: 404, message: 'That activity was not found.' })

  // The cap is per activity, not per upload, so three separate single uploads still stop at three.
  const already = activity._count.photos
  if (already + files.length > MAX_PER_ACTIVITY) {
    const left = Math.max(0, MAX_PER_ACTIVITY - already)
    throw createError({
      statusCode: 400,
      message: left === 0
        ? `This activity already has ${MAX_PER_ACTIVITY} photos. Remove one before adding another.`
        : `This activity already has ${already} photo(s). You can add ${left} more.`,
    })
  }

  // Children without photo consent are never tagged automatically.
  const consenting = activity.participants.filter((p) => p.child.photo_consent).map((p) => p.child_id)
  const withheld = activity.participants.filter((p) => !p.child.photo_consent).map((p) => p.child.full_name)

  const made: number[] = []
  for (const f of files) {
    const file = await storeImage(f.data, f.filename || 'photo.jpg', actor.id)
    const photo = await prisma.activityPhoto.create({
      data: {
        activity_id: activityId, file_id: file.id,
        tags: { create: consenting.map((child_id) => ({ child_id })) },
      },
    })
    made.push(photo.id)
  }

  for (const cid of consenting) {
    await notify(await parentsForChild(cid), {
      title: `New photos from ${activity.title}`,
      body: `${made.length} photo(s) added.`, link: '/parent/photos',
      kind: 'ACTIVITY', entity: 'Activity', entityId: activityId,
    })
  }
  await record(event, {
    action: 'PHOTOS_UPLOADED', entity: 'Activity', entityId: activityId, entityLabel: activity.title,
    after: { count: made.length, tagged: consenting.length, withheld_no_consent: withheld.length },
  })
  return { ok: true, uploaded: made.length, tagged: consenting.length, withheld }
})
