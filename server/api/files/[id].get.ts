import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { getFile } from '~~/server/services/storage'
import { resolveScope, isInScope } from '~~/server/utils/centre'
import { myChildren } from '~~/server/utils/scope'
import { parentAnnouncementWhere } from '~~/server/services/announcements'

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
    include: {
      photos: { include: { tags: true, activity: true } }, child_photo: true, centre_logo: true,
      announcement: { include: { centres: true } },
      obsPhotos: { include: { observation: { select: { child_id: true, deleted_at: true, child: { select: { centre_id: true } } } } } },
    },
  })
  if (!file || file.deleted_at) throw createError({ statusCode: 404, message: 'File not found.' })

  // A branch logo is on every screen of that branch and on its receipts — nothing private.
  if (file.centre_logo) {
    // fall through to streaming it
  } else if (file.announcement && !file.announcement.deleted_at) {
    // A newsletter's picture: whoever may read the newsletter may see it — a parent only
    // while it is running and aimed at one of their children; staff at a branch it reaches.
    const a = file.announcement
    let allowed: boolean
    if (actor.role === 'PARENT') {
      allowed = (await prisma.announcement.count({
        where: { id: a.id, deleted_at: null, ...parentAnnouncementWhere((await myChildren(actor.id)) as any[]) },
      })) > 0
    } else {
      const scope = await resolveScope(event)
      allowed = scope.kind === 'all' || a.is_group_wide || a.centres.some((c) => isInScope(scope, c.centre_id))
        || file.uploaded_by === actor.id
    }
    if (!allowed) throw createError({ statusCode: 404, message: 'File not found.' })
  } else if (actor.role === 'PARENT') {
    const mine = await prisma.childGuardian.findMany({ where: { user_id: actor.id }, select: { child_id: true } })
    const myIds = new Set(mine.map((m) => m.child_id))
    const tagged = file.photos.some((p) => p.tags.some((t) => myIds.has(t.child_id)))
    const isOwnChildPhoto = !!file.child_photo && myIds.has(file.child_photo.id)
    // A progress photo is the parent's to see when it is of their own child.
    const ownProgress = file.obsPhotos.some((o) => !o.observation.deleted_at && myIds.has(o.observation.child_id))
    if (!tagged && !isOwnChildPhoto && !ownProgress) {
      await record(event, {
        action: 'UNAUTHORISED_FILE_ACCESS', severity: 'CRITICAL', entity: 'FileObject',
        entityId: id, entityLabel: file.original,
      })
      throw createError({ statusCode: 403, message: 'That photo does not include your child.' })
    }
  } else {
    /**
     * FileObject is group-level and has no centre_id, so nothing narrows it for staff
     * either — without this, any teacher could read another branch's child photos by
     * walking ids. A file's branch is whatever it is attached to: the child whose
     * profile photo it is, or the activities it was posted to. A file attached to
     * nothing has no branch to check, so only the person who uploaded it may fetch it.
     */
    const scope = await resolveScope(event)
    const centres = [
      ...(file.child_photo ? [file.child_photo.centre_id] : []),
      ...file.photos.map((p) => p.activity.centre_id),
      ...file.obsPhotos.map((o) => o.observation.child.centre_id),
    ]
    const allowed = centres.length
      ? centres.some((c) => isInScope(scope, c))
      : scope.kind === 'all' || file.uploaded_by === actor.id
    if (!allowed) {
      await record(event, {
        action: 'UNAUTHORISED_FILE_ACCESS', severity: 'CRITICAL', entity: 'FileObject',
        entityId: id, entityLabel: file.original,
      })
      throw createError({ statusCode: 404, message: 'File not found.' })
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
