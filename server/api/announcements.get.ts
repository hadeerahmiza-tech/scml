import { readActor, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myChildren } from '~~/server/utils/scope'
import { resolveScope, announcementWhere } from '~~/server/utils/centre'
import { canApprove, targetingOf, parentAnnouncementWhere } from '~~/server/services/announcements'
import { today } from '~~/server/utils/time'

/**
 * Parents see only what is aimed at them; staff see their own branches.
 *
 * A newsletter is targeted through a join table rather than a centre_id column, so the
 * Prisma client cannot narrow this — the branch filter is written out here. Staff used to
 * receive every row in the system regardless of branch or status.
 */
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })

  const where: any = { deleted_at: null }
  const and: any[] = []
  let scope: Awaited<ReturnType<typeof resolveScope>> | null = null

  if (actor.role === 'PARENT') {
    and.push(parentAnnouncementWhere((await myChildren(actor.id)) as any[]))
  } else {
    scope = await resolveScope(event)
    const branch = announcementWhere(scope)
    if (Object.keys(branch).length) and.push(branch)
  }
  if (and.length) where.AND = and

  const rows = await prisma.announcement.findMany({
    where, orderBy: [{ pinned: 'desc' }, { id: 'desc' }], take: 40,
    include: {
      classroom: true,
      reads: { where: { user_id: actor.id } },
      centres: { include: { centre: true } },
    },
  })
  const authors = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.created_by))] } },
    select: { id: true, full_name: true },
  })
  const byId = new Map(authors.map((u) => [u.id, u.full_name]))
  const day = today()
  return rows.map((a) => ({
    id: a.id, title: a.title, body: a.body, tone: a.tone, audience: a.audience,
    is_banner: a.is_banner, pinned: a.pinned, classroom: a.classroom?.name ?? null,
    created_at: a.created_at, read: a.reads.length > 0,
    status: a.status, rejection_reason: a.rejection_reason,
    author: byId.get(a.created_by) || 'Unknown',
    mine: a.created_by === actor.id,
    group_wide: a.is_group_wide,
    centres: a.centres.map((c) => c.centre.name),
    // The days parents see it. Staff see every one; these say which are live.
    starts_on: a.starts_on, ends_on: a.ends_on,
    // the picture is shown on the Newsletter tab only; dashboards show the text
    image_file_id: a.image_file_id,
    program: a.program, classroom_id: a.classroom_id,
    expired: !!a.ends_on && a.ends_on < day,
    scheduled: !!a.starts_on && a.starts_on > day,
    // Whether this admin may approve or delete it: every branch it reaches is theirs.
    can_approve: !!scope && isAdmin(actor) && canApprove(targetingOf(a), scope),
  }))
})
