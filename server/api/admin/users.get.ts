import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { maskId } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const q = getQuery(event)
  const role = String(q.role || '')
  const includeInactive = q.includeInactive === '1'
  const search = q.q ? String(q.q).trim() : ''
  const classroomId = q.classroomId ? Number(q.classroomId) : null
  const users = await prisma.user.findMany({
    where: {
      deleted_at: null, ...(role ? { role: role as any } : {}),
      ...(includeInactive ? {} : { status: { not: 'SUSPENDED' } }),
      ...(search ? { OR: [
        { full_name: { contains: search, mode: 'insensitive' } },
        { nickname: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ] } : {}),
      // Only parents have a classroom "through" their child — a teacher's own classroom
      // is theirs directly (`teaching`), so this only ever narrows the parents tab.
      ...(classroomId ? { guardianships: { some: { child: { classroom_id: classroomId } } } } : {}),
    },
    orderBy: [{ role: 'asc' }, { full_name: 'asc' }],
    include: {
      teaching: { include: { classroom: true } },
      guardianships: { include: { child: { include: { classroom: true } } } },
    },
  })
  return users.map(u => ({
    id: u.id, full_name: u.full_name, nickname: u.nickname, email: u.email, phone: u.phone, role: u.role,
    status: u.status, ic_number: maskId(u.ic_number), must_change_pw: u.must_change_pw,
    has_password: !!u.password_hash,
    last_login_at: u.last_login_at, import_batch_id: u.import_batch_id, nfc_uid: u.nfc_uid,
    classrooms: u.role === 'PARENT'
      ? [...new Set(u.guardianships.map(g => g.child.classroom?.name).filter(Boolean))]
      : u.teaching.map(t => t.classroom.name),
  }))
})
