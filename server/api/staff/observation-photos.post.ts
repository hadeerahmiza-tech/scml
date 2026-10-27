import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { storeImage } from '~~/server/services/upload'
import { record } from '~~/server/utils/audit'
import { resolveScope, assertInScope } from '~~/server/utils/centre'

const MAX_PER_OBS = 3

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, message: 'No photo was received.' })

  const observationId = Number(parts.find((p) => p.name === 'observationId')?.data.toString())
  const files = parts.filter((p) => p.name === 'photos' && p.data?.length)
  if (!observationId) throw createError({ statusCode: 400, message: 'Missing observation ID.' })
  if (!files.length) throw createError({ statusCode: 400, message: 'Choose at least one photo.' })
  if (files.length > MAX_PER_OBS)
    throw createError({ statusCode: 400, message: `Up to ${MAX_PER_OBS} photos per observation.` })

  const obs = await prisma.observation.findUnique({
    where: { id: observationId },
    include: { child: true, domain: true, _count: { select: { photos: true } } },
  })
  if (!obs || obs.deleted_at) throw createError({ statusCode: 404, message: 'Observation not found.' })
  // Parents of this child see these photos, so the child must be at one of my branches.
  assertInScope(await resolveScope(event), obs.child.centre_id)

  const already = obs._count.photos
  if (already + files.length > MAX_PER_OBS) {
    const left = Math.max(0, MAX_PER_OBS - already)
    throw createError({
      statusCode: 400,
      message: left === 0
        ? `This observation already has ${MAX_PER_OBS} photos.`
        : `This observation already has ${already} photo(s). You can add ${left} more.`,
    })
  }

  const made: number[] = []
  for (const f of files) {
    const file = await storeImage(f.data, f.filename || 'photo.jpg', actor.id)
    const photo = await prisma.observationPhoto.create({
      data: { observation_id: observationId, file_id: file.id },
    })
    made.push(photo.id)
  }

  await record(event, {
    action: 'OBSERVATION_PHOTOS_UPLOADED', entity: 'Observation', entityId: observationId,
    entityLabel: obs.child.full_name, after: { count: made.length, domain: obs.domain.code },
  })
  return { ok: true, uploaded: made.length }
})
