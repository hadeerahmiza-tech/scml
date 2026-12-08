import { requireParent, myChildrenEldestFirst } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { today } from '~~/server/services/attendance'

/** Every child this parent has, each with their own day. */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const kids = await myChildrenEldestFirst(actor.id)
  const ids = kids.map((k) => k.id)
  const date = today()

  const [atts, acts, memos, invoices] = await Promise.all([
    prisma.attendance.findMany({ where: { child_id: { in: ids }, date }, include: { temperatures: { orderBy: { id: 'desc' } }, reentries: { orderBy: { id: 'asc' } } } }),
    prisma.activity.findMany({
      where: { deleted_at: null, participants: { some: { child_id: { in: ids } } } },
      orderBy: [{ date: 'desc' }, { id: 'desc' }], take: 30,
      include: {
        classroom: true, domains: { include: { domain: true } }, participants: { where: { child_id: { in: ids } } },
        // Only photos one of these children is tagged in — the preview is picked from them.
        photos: {
          where: { tags: { some: { child_id: { in: ids } } } }, orderBy: { id: 'asc' },
          select: { file_id: true, child_id: true, tags: { where: { child_id: { in: ids } }, select: { child_id: true } } },
        },
      },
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
      return {
        id: k.id, name: k.full_name, nickname: k.nickname || k.full_name, student_id: k.student_id,
        centre_id: k.centre_id,
        classroom: k.classroom?.name ?? null, program: k.program,
        photo_file_id: k.photo_file_id,
        allergies: k.allergies,
        today: {
          state, check_in_at: a?.check_in_at ?? null, check_out_at: a?.check_out_at ?? null,
          temperature: temp ? Number(temp.celsius) : null, is_fever: temp?.is_fever ?? false,
          absent_reason: a?.absent_reason ?? null,
          // went out during the day (a clinic visit, lunch with you) and came back
          reentries: (a?.reentries ?? []).map((r) => ({ left_at: r.left_at, returned_at: r.returned_at, reason: r.reason, reason_note: r.reason_note })),
        },
        // The latest two; the full log is on the Activities tab.
        activities: acts
          .filter((x) => x.participants.some((p) => p.child_id === k.id))
          .slice(0, 2)
          .map((x) => {
            const theirs = x.photos.filter((ph) => ph.tags.some((t) => t.child_id === k.id))
            return {
              id: x.id, title: x.title, description: x.description, date: x.date,
              classroom: x.classroom?.name, scope: x.scope,
              domains: x.domains.map((d) => ({ en: d.domain.name_en, bm: d.domain.name_bm })),
              note: x.participants.find((p) => p.child_id === k.id)?.note || null,
              // One picture to show: their own close-up if there is one, else a group photo.
              preview: (theirs.find((ph) => ph.child_id === k.id) ?? theirs[0])?.file_id ?? null,
              photo_count: theirs.length,
            }
          }),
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
