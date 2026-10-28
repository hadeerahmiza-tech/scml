import { requireParent, myChildren } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'

/** Every child this parent has, each with their own day. */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  // Enrolled children first, eldest first: the eldest active child is the one whose branch
  // the parent screens open on (server/utils/brand.ts).
  const kids = ((await myChildren(actor.id)).filter(Boolean) as any[])
    .sort((a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE') || +a.dob - +b.dob || a.id - b.id)
  const ids = kids.map((k) => k.id)
  const date = today()

  const [atts, acts, obs, memos, invoices] = await Promise.all([
    prisma.attendance.findMany({ where: { child_id: { in: ids }, date }, include: { temperatures: { orderBy: { id: 'desc' } } } }),
    prisma.activity.findMany({
      where: { deleted_at: null, participants: { some: { child_id: { in: ids } } } },
      orderBy: [{ date: 'desc' }, { id: 'desc' }], take: 30,
      include: { classroom: true, domains: { include: { domain: true } }, participants: { where: { child_id: { in: ids } } } },
    }),
    prisma.observation.findMany({
      // A note an admin removed must not stay on the parent's screen.
      where: { child_id: { in: ids }, deleted_at: null }, orderBy: { observed_on: 'desc' }, take: 60,
      include: { domain: true, photos: { select: { file_id: true } } },
    }),
    prisma.parentMemo.findMany({ where: { child_id: { in: ids } }, orderBy: { id: 'desc' }, take: 10, include: { child: true } }),
    prisma.invoice.findMany({ where: { child_id: { in: ids }, status: { in: ['UNPAID', 'OVERDUE', 'PARTIAL'] } }, include: { child: true } }),
  ])

  const attByChild = new Map(atts.map((a) => [a.child_id, a]))

  return {
    children: kids.map((k) => {
      const a = attByChild.get(k.id)
      const temp = a?.temperatures?.[0]
      let state = 'NOT_IN'
      if (a?.absent_reason) state = 'ABSENT'
      else if (a?.check_out_at) state = 'OUT'
      else if (a?.check_in_at) state = a.temperatures.length ? 'IN' : 'NEED_TEMP'
      const childObs = obs.filter((o) => o.child_id === k.id)
      return {
        id: k.id, name: k.full_name, nickname: k.nickname || k.full_name, student_id: k.student_id,
        classroom: k.classroom?.name ?? null, program: k.program,
        photo_file_id: k.photo_file_id,
        allergies: k.allergies,
        today: {
          state, check_in_at: a?.check_in_at ?? null, check_out_at: a?.check_out_at ?? null,
          temperature: temp ? Number(temp.celsius) : null, is_fever: temp?.is_fever ?? false,
          absent_reason: a?.absent_reason ?? null,
        },
        activities: acts
          .filter((x) => x.participants.some((p) => p.child_id === k.id))
          .slice(0, 8)
          .map((x) => ({
            id: x.id, title: x.title, description: x.description, date: x.date,
            classroom: x.classroom?.name, scope: x.scope,
            domains: x.domains.map((d) => d.domain.name_en),
            note: x.participants.find((p) => p.child_id === k.id)?.note || null,
          })),
        progress: childObs.slice(0, 12).map((o) => ({
          domain: o.domain.name_en, bm: o.domain.name_bm, code: o.domain.code,
          level: o.level, note: o.note, observed_on: o.observed_on,
          photos: o.photos.map((p) => p.file_id),
        })),
        progressSummary: summarise(childObs),
      }
    }),
    memos: memos.map((m) => ({
      id: m.id, type: m.type, body: m.body, status: m.status, for_date: m.for_date,
      child: m.child.nickname || m.child.full_name, staff_reply: m.staff_reply,
    })),
    invoices: invoices.map((i) => ({
      id: i.id, invoice_no: i.invoice_no, child: i.child.full_name,
      total: Number(i.total), paid: Number(i.paid_amount), due_on: i.due_on, status: i.status,
    })),
  }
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
