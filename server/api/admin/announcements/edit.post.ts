import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { resolveScope } from '~~/server/utils/centre'
import { deleteFile } from '~~/server/services/storage'
import { canApprove, targetingOf, runDates, attachableImage } from '~~/server/services/announcements'

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null)
const day = (v: unknown) => (v ? String(v).slice(0, 10) : null)

/**
 * An admin corrects a newsletter already written — the wording, tone, banner/pin, the
 * days it shows, its picture. Who it is for is not changed here: families were notified
 * on that basis, so a different audience is a new newsletter. Editing does not notify again.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const a = await prisma.announcement.findUnique({ where: { id: Number(b.id) }, include: { centres: true, image: true } })
  if (!a || a.deleted_at) throw createError({ statusCode: 404, message: 'Newsletter not found.' })
  if (!canApprove(targetingOf(a), await resolveScope(event)))
    throw createError({ statusCode: 403, message: 'That newsletter reaches another branch, so only a super admin can change it.' })
  if (a.status === 'REJECTED') throw createError({ statusCode: 400, message: 'That newsletter was sent back. The teacher writes a new one.' })

  const title = String(b.title ?? '').trim(), body = String(b.body ?? '').trim()
  if (!title || !body) throw createError({ statusCode: 400, message: 'A newsletter needs a title and a message.' })

  // Dates are checked only when they change, so fixing a typo in a newsletter that has
  // already ended does not force new dates on it.
  const start = b.startsOn === undefined ? iso(a.starts_on) : day(b.startsOn)
  const end = b.endsOn === undefined ? iso(a.ends_on) : day(b.endsOn)
  const dates = start !== iso(a.starts_on) || end !== iso(a.ends_on) ? runDates(start, end) : {}

  const image_file_id = b.imageFileId === undefined ? a.image_file_id : await attachableImage(b.imageFileId, actor.id, a.image_file_id)

  const updated = await prisma.announcement.update({
    where: { id: a.id },
    data: {
      title, body,
      ...(b.tone && ['INFO', 'IMPORTANT', 'CELEBRATION'].includes(b.tone) ? { tone: b.tone } : {}),
      ...(b.isBanner !== undefined ? { is_banner: !!b.isBanner } : {}),
      ...(b.pinned !== undefined ? { pinned: !!b.pinned } : {}),
      ...dates, image_file_id,
    },
  })

  // A picture taken off or replaced is not needed by anything else.
  if (a.image && a.image.id !== updated.image_file_id) {
    await deleteFile(a.image.path, a.image.url).catch(() => {})
    if (a.image.thumb_path) await deleteFile(a.image.thumb_path, a.image.thumb_url).catch(() => {})
    await prisma.fileObject.update({ where: { id: a.image.id }, data: { deleted_at: new Date() } }).catch(() => {})
  }

  const pick = (x: typeof a) => ({
    title: x.title, body: x.body, tone: x.tone, is_banner: x.is_banner, pinned: x.pinned,
    starts_on: iso(x.starts_on), ends_on: iso(x.ends_on), image_file_id: x.image_file_id,
  })
  await record(event, {
    action: 'ANNOUNCEMENT_EDITED', entity: 'Announcement', entityId: a.id, entityLabel: updated.title,
    before: pick(a), after: pick(updated as any),
  })
  return { ok: true }
})
