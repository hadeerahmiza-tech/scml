import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, assertUserInScope, branchesOfUser } from '~~/server/utils/centre'

/**
 * Admin only — this is the screen that carries a family's contact details.
 *
 * `User` is group-level and so carries no centre_id, which means the Prisma client
 * cannot narrow anything here: every branch filter below is written by hand. Reaching
 * for somebody at another branch has to 404 rather than answer.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const id = Number(getQuery(event).id)
  const scope = await resolveScope(event)
  const all = scope.kind === 'all'
  const mine = { centre_id: { in: all ? [] : scope.ids } }

  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      guardianships: {
        include: { child: { include: { classroom: true } } },
        ...(all ? {} : { where: { child: mine } }),
      },
      teaching: {
        include: { classroom: true },
        ...(all ? {} : { where: { classroom: mine } }),
      },
    },
  })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })

  // Visible only through a shared branch: a staff membership, or a child enrolled at one
  // of mine. Without this a branch admin could read any family in the group by id.
  await assertUserInScope(scope, id)

  const childIds = user.guardianships.map((g) => g.child_id)
  const [invoices, memos] = await Promise.all([
    prisma.invoice.findMany({ where: { child_id: { in: childIds } }, orderBy: { id: 'desc' }, take: 6, include: { child: true } }),
    // Notes carry no branch; limit them to the children shown, which are this admin's.
    prisma.parentMemo.findMany({ where: { parent_id: id, child_id: { in: childIds } }, orderBy: { id: 'desc' }, take: 5, include: { child: true } }),
  ])

  const result: any = {
    id: user.id, full_name: user.full_name, nickname: user.nickname, email: user.email, phone: user.phone,
    role: user.role, status: user.status,
    must_change_pw: user.must_change_pw, last_login_at: user.last_login_at,
    created_at: user.created_at, has_card: !!user.nfc_uid,
    // Where this person belongs: for a parent, their home branch plus their children's.
    // The children offered for linking come only from these.
    branch_ids: (await branchesOfUser(id))?.ids ?? [],
    classrooms: user.teaching.map((t) => t.classroom.name),
    children: user.guardianships.map((g) => ({
      id: g.child.id, name: g.child.full_name, nickname: g.child.nickname,
      classroom: g.child.classroom?.name ?? null, status: g.child.status,
      relationship: g.relationship, is_primary: g.is_primary, is_billing: g.is_billing,
      can_pickup: g.can_pickup, allergies: g.child.allergies,
    })),
    invoices: invoices.map((i) => ({
      invoice_no: i.invoice_no, child: i.child.full_name, total: Number(i.total),
      paid: Number(i.paid_amount), status: i.status, due_on: i.due_on,
    })),
    memos: memos.map((m) => ({ type: m.type, body: m.body, for_date: m.for_date, status: m.status, child: m.child.full_name })),
  }

  if (user.role !== 'PARENT') {
    result.start_date = user.start_date
    result.staff_number = user.staff_number
    result.kwsp_number = user.kwsp_number
    result.income_tax_number = user.income_tax_number
    result.bank_name = user.bank_name
    result.bank_account_number = user.bank_account_number
    result.has_kap_certificate = user.has_kap_certificate
    result.spouse_name = user.spouse_name
    result.spouse_phone = user.spouse_phone
    result.spouse_relationship = user.spouse_relationship
    result.guardian_name = user.guardian_name
    result.guardian_phone = user.guardian_phone
    result.guardian_relationship = user.guardian_relationship
  }

  return result
})
