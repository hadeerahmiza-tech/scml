import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { maskId } from '~~/server/utils/audit'
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  const u = await prisma.user.findUnique({
    where: { id: actor.id },
    include: { teaching: { include: { classroom: true } }, guardianships: { include: { child: true } } },
  })
  if (!u) throw createError({ statusCode: 404, message: 'Account not found.' })
  return {
    id: u.id, full_name: u.full_name, email: u.email, phone: u.phone,
    ic_number: maskId(u.ic_number), role: u.role, status: u.status,
    last_login_at: u.last_login_at, must_change_pw: u.must_change_pw,
    classrooms: u.teaching.map((t) => t.classroom.name),
    children: u.guardianships.filter((g) => g.child).map((g) => ({
      id: g.child.id, name: g.child.full_name, relationship: g.relationship,
    })),
  }
})
