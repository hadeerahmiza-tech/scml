import type { MultiPartData } from 'h3'
import { prisma } from '../utils/prisma'
import { storeImage } from './upload'
import { notify } from './notify'

/** Photos of the whole group, per activity. */
export const MAX_GROUP_PHOTOS = 3
/** Close-ups of one child, per activity. */
export const MAX_CLOSEUPS = 2

type Participant = { child_id: number; child: { full_name: string; nickname: string | null; photo_consent: boolean } }
type ActivityWithParticipants = { id: number; title: string; participants: Participant[] }

/** Multipart fields: `photos` for the group, `closeup_<childId>` for one child. */
export function splitPhotoParts(parts: MultiPartData[]) {
  const group = parts.filter((p) => p.name === 'photos' && p.data?.length)
  const closeups = new Map<number, MultiPartData[]>()
  for (const p of parts) {
    const m = /^closeup_(\d+)$/.exec(p.name || '')
    if (!m || !p.data?.length) continue
    const id = Number(m[1])
    closeups.set(id, [...(closeups.get(id) || []), p])
  }
  return { group, closeups }
}

const nameOf = (c: Participant['child']) => c.nickname || c.full_name

/**
 * Everything is checked before anything is stored, so a refused close-up never leaves
 * half an upload behind. Caps count what the activity already has, not just this request.
 */
export async function attachPhotos(
  activity: ActivityWithParticipants,
  group: MultiPartData[], closeups: Map<number, MultiPartData[]>, actorId: number,
) {
  const byChild = new Map(activity.participants.map((p) => [p.child_id, p.child]))
  const existing = await prisma.activityPhoto.groupBy({
    by: ['child_id'], where: { activity_id: activity.id }, _count: true,
  })
  const countFor = (childId: number | null) => existing.find((e) => e.child_id === childId)?._count ?? 0

  const haveGroup = countFor(null)
  if (haveGroup + group.length > MAX_GROUP_PHOTOS) {
    const left = Math.max(0, MAX_GROUP_PHOTOS - haveGroup)
    throw createError({
      statusCode: 400,
      message: left === 0
        ? `This activity already has ${MAX_GROUP_PHOTOS} photos. Remove one before adding another.`
        : `This activity already has ${haveGroup} photo(s). You can add ${left} more.`,
    })
  }
  for (const [childId, files] of closeups) {
    const child = byChild.get(childId)
    if (!child) throw createError({ statusCode: 400, message: 'A close-up was given for a child who did not take part.' })
    // A close-up names one child outright, so consent is a hard stop, not a silent skip.
    if (!child.photo_consent)
      throw createError({ statusCode: 400, message: `${nameOf(child)} has no photo consent, so no close-up can be added.` })
    if (countFor(childId) + files.length > MAX_CLOSEUPS)
      throw createError({ statusCode: 400, message: `Up to ${MAX_CLOSEUPS} close-ups of ${nameOf(child)} per activity.` })
  }

  // Children without photo consent are never tagged in a group photo.
  const consenting = activity.participants.filter((p) => p.child.photo_consent).map((p) => p.child_id)
  const withheld = activity.participants.filter((p) => !p.child.photo_consent).map((p) => p.child.full_name)

  for (const f of group) {
    const file = await storeImage(f.data, f.filename || 'photo.jpg', actorId)
    await prisma.activityPhoto.create({
      data: { activity_id: activity.id, file_id: file.id, tags: { create: consenting.map((child_id) => ({ child_id })) } },
    })
  }
  const closeupCounts = new Map<number, number>()
  for (const [childId, files] of closeups) {
    for (const f of files) {
      const file = await storeImage(f.data, f.filename || 'photo.jpg', actorId)
      // Tagged to this child alone: no other family ever sees it.
      await prisma.activityPhoto.create({
        data: { activity_id: activity.id, file_id: file.id, child_id: childId, tags: { create: [{ child_id: childId }] } },
      })
    }
    closeupCounts.set(childId, files.length)
  }

  return {
    uploaded: group.length, tagged: group.length ? consenting.length : 0,
    withheld: group.length ? withheld : [], closeups: closeupCounts,
    consenting: new Set(consenting),
  }
}

/**
 * One notification per parent, however many children of theirs took part and however
 * many photos came with it. `isNew` is the first save; otherwise only parents whose
 * children actually got a photo hear about it.
 */
export async function notifyActivityParents(
  activity: ActivityWithParticipants,
  photos: Awaited<ReturnType<typeof attachPhotos>> | null,
  isNew: boolean,
) {
  // Every participant's parents in one query, rather than one per child.
  const links = await prisma.childGuardian.findMany({
    where: { child_id: { in: activity.participants.map((p) => p.child_id) }, user_id: { not: null } },
    select: { child_id: true, user_id: true },
  })
  const perParent = new Map<number, Participant[]>()
  for (const p of activity.participants) {
    for (const uid of new Set(links.filter((l) => l.child_id === p.child_id).map((l) => l.user_id!)))
      perParent.set(uid, [...(perParent.get(uid) || []), p])
  }

  let sent = 0
  for (const [uid, kids] of perParent) {
    const seesGroup = !!photos?.uploaded && kids.some((k) => photos.consenting.has(k.child_id))
    const closeupBits = kids
      .filter((k) => photos?.closeups.get(k.child_id))
      .map((k) => `${photos!.closeups.get(k.child_id)} close-up(s) of ${nameOf(k.child)}`)
    if (!isNew && !seesGroup && !closeupBits.length) continue

    const body = [
      kids.map((k) => nameOf(k.child)).join(', '),
      seesGroup ? `${photos!.uploaded} photo(s)` : null,
      ...closeupBits,
    ].filter(Boolean).join(' · ')
    await notify([uid], {
      title: isNew ? `New activity: ${activity.title}` : `New photos from ${activity.title}`,
      body, link: seesGroup || closeupBits.length ? '/parent/activities' : '/parent',
      kind: 'ACTIVITY', entity: 'Activity', entityId: activity.id,
    })
    sent++
  }
  return sent
}
