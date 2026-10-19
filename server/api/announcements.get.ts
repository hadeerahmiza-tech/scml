import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { myChildren } from '~~/server/utils/scope'
import { resolveScope } from '~~/server/utils/centre'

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
  const today = new Date()

  const where: any = { deleted_at: null }
  const and: any[] = []

  if (actor.role === 'PARENT') {
    where.status = 'PUBLISHED'
    const kids = await myChildren(actor.id)
    const kidCentres = [...new Set(kids.map((k) => k!.centre_id))]
    and.push(
      { OR: [{ is_group_wide: true }, { centres: { some: { centre_id: { in: kidCentres } } } }] },
      {
        OR: [
          { audience: 'ALL' },
          { audience: 'PROGRAM', program: { in: kids.map((k) => k!.program) } },
          { audience: 'CLASSROOM', classroom_id: { in: kids.map((k) => k!.classroom_id!).filter(Boolean) } },
        ],
      },
      { OR: [{ starts_on: null }, { starts_on: { lte: today } }] },
      { OR: [{ ends_on: null }, { ends_on: { gte: today } }] },
    )
  } else {
    const scope = await resolveScope(event)
    if (scope.kind === 'some')
      and.push({ OR: [{ is_group_wide: true }, { centres: { some: { centre_id: { in: scope.ids } } } }] })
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
  return rows.map((a) => ({
    id: a.id, title: a.title, body: a.body, tone: a.tone, audience: a.audience,
    is_banner: a.is_banner, pinned: a.pinned, classroom: a.classroom?.name ?? null,
    created_at: a.created_at, read: a.reads.length > 0,
    status: a.status, rejection_reason: a.rejection_reason,
    author: byId.get(a.created_by) || 'Unknown',
    mine: a.created_by === actor.id,
    group_wide: a.is_group_wide,
    centres: a.centres.map((c) => c.centre.name),
  }))
})
