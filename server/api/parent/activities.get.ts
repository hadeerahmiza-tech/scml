import { requireParent, assertMyChild } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/utils/time'

const LATEST = 3
const PAGE = 10

/**
 * One child's activities: today's in the order they happened, then the latest earlier ones
 * newest first — three to begin with, more a page at a time. Each comes with the photos
 * that child is in: the group photos they are tagged in and their own close-ups. Tags are
 * what decide it, so a child without photo consent is never shown in a group photo here.
 */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const q = getQuery(event)
  const childId = Number(q.childId)
  if (!childId) return { today: [], rows: [], more: false }
  await assertMyChild(actor.id, childId)
  const offset = Math.max(0, Number(q.offset) || 0)
  const take = offset ? PAGE : LATEST
  const day = today()

  const where = { deleted_at: null, participants: { some: { child_id: childId } } }
  const include = {
    classroom: true, domains: { include: { domain: true } },
    participants: { where: { child_id: childId } },
    photos: {
      where: { tags: { some: { child_id: childId } } },
      orderBy: [{ child_id: { sort: 'asc' as const, nulls: 'first' as const } }, { id: 'asc' as const }],
      select: { id: true, file_id: true, child_id: true },
    },
  }
  const [todays, earlier] = await Promise.all([
    offset ? [] : prisma.activity.findMany({
      where: { ...where, date: day },
      orderBy: [{ start_time: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }], include,
    }),
    prisma.activity.findMany({
      where: { ...where, date: { lt: day } },
      orderBy: [{ date: 'desc' }, { id: 'desc' }], skip: offset, take: take + 1, include,
    }),
  ])

  const shape = (a: (typeof earlier)[number]) => ({
    id: a.id, title: a.title, description: a.description, date: a.date,
    start_time: a.start_time, end_time: a.end_time, scope: a.scope,
    classroom: a.classroom?.name ?? null,
    domains: a.domains.map((d) => ({ en: d.domain.name_en, bm: d.domain.name_bm })),
    note: a.participants[0]?.note || null,
    photos: a.photos.map((p) => ({ id: p.id, file_id: p.file_id, closeup: p.child_id != null })),
  })
  return { today: todays.map(shape), rows: earlier.slice(0, take).map(shape), more: earlier.length > take }
})
