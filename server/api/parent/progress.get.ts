import { requireParent, myChildrenEldestFirst } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'

/**
 * Each child's progress in the PERMATA areas: where they are now in each area, and the
 * teachers' notes behind it, newest first.
 */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildrenEldestFirst(actor.id)
  const obs = await prisma.observation.findMany({
    // A note an admin removed must not stay on the parent's screen.
    where: { child_id: { in: kids.map((k) => k.id) }, deleted_at: null },
    orderBy: [{ observed_on: 'desc' }, { id: 'desc' }], take: 300,
    include: { domain: true, photos: { select: { file_id: true } } },
  })
  return kids.map((k) => {
    const childObs = obs.filter((o) => o.child_id === k.id)
    return {
      id: k.id, nickname: k.nickname || k.full_name, photo_file_id: k.photo_file_id,
      summary: summarise(childObs),
      notes: childObs.slice(0, 40).map((o) => ({
        id: o.id, domain: o.domain.name_en, bm: o.domain.name_bm, code: o.domain.code,
        level: o.level, note: o.note, observed_on: o.observed_on,
        photos: o.photos.map((p) => p.file_id),
      })),
    }
  })
})

/** Latest level per domain, so the parent sees where the child is now. */
function summarise(obs: any[]) {
  const latest = new Map<string, any>()
  for (const o of obs) if (!latest.has(o.domain.code)) latest.set(o.domain.code, o)
  const score = { EMERGING: 1, DEVELOPING: 2, ACHIEVED: 3 } as Record<string, number>
  return [...latest.values()].map((o) => ({
    code: o.domain.code, domain: o.domain.name_en, bm: o.domain.name_bm,
    level: o.level, score: score[o.level],
  }))
}
