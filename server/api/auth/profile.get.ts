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
    id: u.id, full_name: u.full_name, nickname: u.nickname, email: u.email, phone: u.phone,
    ic_number: maskId(u.ic_number), role: u.role, status: u.status,
    last_login_at: u.last_login_at, must_change_pw: u.must_change_pw,
    start_date: u.start_date, staff_number: u.staff_number, kwsp_number: u.kwsp_number,
    income_tax_number: u.income_tax_number, bank_name: u.bank_name,
    bank_account_number: u.bank_account_number, has_kap_certificate: u.has_kap_certificate,
    spouse_name: u.spouse_name, spouse_phone: u.spouse_phone, spouse_relationship: u.spouse_relationship,
    guardian_name: u.guardian_name, guardian_phone: u.guardian_phone, guardian_relationship: u.guardian_relationship,
    classrooms: u.teaching.map((t) => t.classroom.name),
    children: u.guardianships.filter((g) => g.child).map((g) => ({
      id: g.child.id, name: g.child.full_name, relationship: g.relationship,
    })),
  }
})
