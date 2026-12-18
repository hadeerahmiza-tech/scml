import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myClassroomIds, activitiesOfRooms } from '~~/server/utils/scope'

/** A teacher sees the activities of their own classrooms; an admin the whole branch. */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const q = getQuery(event)
  const where: any = { deleted_at: null }
  if (q.classroomId) where.classroom_id = Number(q.classroomId)
  if (q.childId) where.OR = [{ child_id: Number(q.childId) }, { participants: { some: { child_id: Number(q.childId) } } }]
  if (q.date) where.date = new Date(String(q.date))
  where.AND = [activitiesOfRooms(await myClassroomIds(actor))]
  const acts = await prisma.activity.findMany({
    where, orderBy: [{ date: 'desc' }, { id: 'desc' }], take: 100,
    include: {
      classroom: true, child: true,
      domains: { include: { domain: true } },
      participants: { include: { child: true } },
      photos: true,
      plan: { select: { reviewed_at: true } },
    },
  })
  return acts.map((a) => ({
    id: a.id, scope: a.scope, date: a.date, title: a.title, description: a.description,
    start_time: a.start_time, end_time: a.end_time,
    classroom: a.classroom?.name ?? null, child: a.child?.full_name ?? null,
    domains: a.domains.map((d) => ({ code: d.domain.code, name: d.domain.name_en, bm: d.domain.name_bm })),
    participants: a.participants.map((p) => ({ id: p.child_id, name: p.child.full_name, nickname: p.child.nickname, note: p.note, photo_consent: p.child.photo_consent })),
    photos: a.photos.filter((ph) => !ph.child_id).map((ph) => ({ id: ph.id, file_id: ph.file_id })),
    // Close-ups sit under the child they are of, not in the group strip.
    closeups: a.photos.filter((ph) => ph.child_id).map((ph) => ({ id: ph.id, file_id: ph.file_id, child_id: ph.child_id })),
    // The teacher's RPA: none yet, written, or written and reviewed.
    rpa: a.plan ? (a.plan.reviewed_at ? 'REVIEWED' : 'WRITTEN') : null,
  }))
})
