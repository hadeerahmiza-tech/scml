import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope } from '~~/server/utils/centre'

/**
 * People are group-level — one login, and a staff member may work at more than one
 * branch — so `User` carries no centre_id and the Prisma client cannot narrow this for
 * us. Everything here is therefore filtered by hand, including the nested rows: a parent
 * with a child at each branch must not reveal the other branch's classroom to an admin
 * who cannot see it.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const q = getQuery(event)
  const role = String(q.role || '')
  const includeInactive = q.includeInactive === '1'
  const search = q.q ? String(q.q).trim() : ''
  const classroomId = q.classroomId ? Number(q.classroomId) : null

  const scope = await resolveScope(event)
  const all = scope.kind === 'all'
  const ids = all ? [] : scope.ids
  const mine = { centre_id: { in: ids } }

  const users = await prisma.user.findMany({
    where: {
      deleted_at: null, ...(role ? { role: role as any } : {}),
      ...(includeInactive ? {} : { status: { not: 'SUSPENDED' } }),
      AND: [
        ...(search ? [{ OR: [
          { full_name: { contains: search, mode: 'insensitive' as const } },
          { nickname: { contains: search, mode: 'insensitive' as const } },
          { email: { contains: search, mode: 'insensitive' as const } },
        ] }] : []),
        // Staff are reachable through their own branch memberships; a parent through the
        // branches their children are enrolled at.
        ...(all ? [] : [{ OR: [
          { centres: { some: mine } },
          { guardianships: { some: { child: mine } } },
        ] }]),
        // Only parents have a classroom "through" their child — a teacher's own classroom
        // is theirs directly (`teaching`), so this only ever narrows the parents tab.
        ...(classroomId ? [{ guardianships: { some: { child: { classroom_id: classroomId } } } }] : []),
      ],
    },
    orderBy: [{ role: 'asc' }, { full_name: 'asc' }],
    include: {
      teaching: {
        include: { classroom: true },
        ...(all ? {} : { where: { classroom: mine } }),
      },
      guardianships: {
        include: { child: { include: { classroom: true, centre: true } } },
        ...(all ? {} : { where: { child: mine } }),
      },
      centres: { include: { centre: true } },
    },
  })

  return users.map((u) => ({
    id: u.id, full_name: u.full_name, nickname: u.nickname, email: u.email, phone: u.phone, role: u.role,
    status: u.status, must_change_pw: u.must_change_pw,
    has_password: !!u.password_hash,
    last_login_at: u.last_login_at, import_batch_id: u.import_batch_id, nfc_uid: u.nfc_uid,
    classrooms: u.role === 'PARENT'
      ? [...new Set(u.guardianships.map((g) => g.child.classroom?.name).filter(Boolean))]
      : u.teaching.map((t) => t.classroom.name),
    classroom_ids: u.role === 'PARENT'
      ? [...new Set(u.guardianships.map((g) => g.child.classroom_id).filter(Boolean))]
      : u.teaching.map((t) => t.classroom_id),
    // A parent with nobody linked has no branch and so sees nothing. Counted rather than
    // inferred from `centres` being empty, which is also true of a branchless staff member.
    children_count: u.guardianships.length,
    // A parent's branches are their home branch plus their children's; the home branch is
    // also given on its own, since it is the one a super admin changes.
    centres: u.role === 'PARENT'
      ? [...new Set([...u.centres.map((c) => c.centre.name), ...u.guardianships.map((g) => g.child.centre.name)])]
      : u.centres.filter((c) => all || ids.includes(c.centre_id)).map((c) => c.centre.name),
    home_branch: u.role === 'PARENT' ? (u.centres[0]?.centre.name ?? null) : undefined,
  }))
})
