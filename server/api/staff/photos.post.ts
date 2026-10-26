import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { assertPhotosEnabled } from '~~/server/utils/settings'
import { attachPhotos, notifyActivityParents, splitPhotoParts } from '~~/server/services/activityPhotos'

/** Photos added to an activity after it was saved: group shots and/or close-ups. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  await assertPhotosEnabled()
  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, message: 'No photo was received.' })

  const activityId = Number(parts.find((p) => p.name === 'activityId')?.data.toString())
  const { group, closeups } = splitPhotoParts(parts)
  if (!activityId) throw createError({ statusCode: 400, message: 'Choose which activity these photos belong to.' })
  if (!group.length && !closeups.size) throw createError({ statusCode: 400, message: 'Choose at least one photo.' })

  const activity = await prisma.activity.findUnique({
    where: { id: activityId },
    include: { participants: { include: { child: true } } },
  })
  if (!activity) throw createError({ statusCode: 404, message: 'That activity was not found.' })

  const photos = await attachPhotos(activity, group, closeups, actor.id)
  await notifyActivityParents(activity, photos, false)

  const closeupTotal = [...photos.closeups.values()].reduce((a, n) => a + n, 0)
  await record(event, {
    action: 'PHOTOS_UPLOADED', entity: 'Activity', entityId: activityId, entityLabel: activity.title,
    after: { count: photos.uploaded, closeups: closeupTotal, tagged: photos.tagged, withheld_no_consent: photos.withheld.length },
  })
  return { ok: true, uploaded: photos.uploaded, closeups: closeupTotal, tagged: photos.tagged, withheld: photos.withheld }
})
