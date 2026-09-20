import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, parentsForClassroom } from '~~/server/services/notify'
import { assertMyClassroom } from '~~/server/utils/scope'

/**
 * An admin publishes straight away. A teacher's newsletter waits for an admin —
 * so nothing reaches every family in the centre without a second pair of eyes.
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const b = await readBody(event)
  if (!b.title?.trim() || !b.body?.trim())
    throw createError({ statusCode: 400, message: 'A newsletter needs a title and a message.' })

  if (b.classroomId) await assertMyClassroom(actor, Number(b.classroomId))
  const isAdmin = actor.role === 'ADMIN'

  const a = await prisma.announcement.create({
    data: {
      title: b.title.trim(), body: b.body.trim(),
      audience: b.audience || 'ALL', program: b.program || null,
      classroom_id: b.classroomId ? Number(b.classroomId) : null,
      tone: b.tone || 'INFO', is_banner: !!b.isBanner, pinned: !!b.pinned,
      starts_on: b.startsOn ? new Date(b.startsOn) : null,
      ends_on: b.endsOn ? new Date(b.endsOn) : null,
      created_by: actor.id,
      status: isAdmin ? 'PUBLISHED' : 'PENDING',
      approved_by: isAdmin ? actor.id : null,
      approved_at: isAdmin ? new Date() : null,
    },
  })

  if (!isAdmin) {
    const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE', deleted_at: null } })
    await notify(admins.map((x) => x.id), {
      title: `Newsletter to approve — "${a.title}"`,
      body: `${actor.full_name} wrote it for ${a.classroom_id ? 'one classroom' : 'everyone'}.`,
      link: '/admin/announcements', kind: 'APPROVAL', entity: 'Announcement', entityId: a.id,
    })
    await record(event, {
      action: 'ANNOUNCEMENT_SUBMITTED', entity: 'Announcement', entityId: a.id,
      entityLabel: a.title, after: { audience: a.audience, status: 'PENDING' },
    })
    return { ok: true, id: a.id, status: 'PENDING', notified: admins.length }
  }

  const targets = await audienceTargets(a)
  await notify(targets, { title: a.title, body: a.body.slice(0, 160), link: '/parent/news', kind: 'NEWS', entity: 'Announcement', entityId: a.id })
  await record(event, {
    action: 'ANNOUNCEMENT_PUBLISHED', entity: 'Announcement', entityId: a.id,
    entityLabel: a.title, after: { audience: a.audience, notified: targets.length },
  })
  return { ok: true, id: a.id, status: 'PUBLISHED', notified: targets.length }
})

export async function audienceTargets(a: any) {
  if (a.audience === 'CLASSROOM' && a.classroom_id) return parentsForClassroom(a.classroom_id)
  const gs = await prisma.childGuardian.findMany({ where: { user_id: { not: null } } })
  return [...new Set(gs.map((g) => g.user_id!))]
}
