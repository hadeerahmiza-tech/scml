import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { maskId } from '~~/server/utils/audit'

/** Admin only — this is the screen that carries a family's contact details. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const id = Number(getQuery(event).id)
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      guardianships: { include: { child: { include: { classroom: true } } } },
      teaching: { include: { classroom: true } },
    },
  })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })

  const childIds = user.guardianships.map((g) => g.child_id)
  const [invoices, memos] = await Promise.all([
    prisma.invoice.findMany({ where: { child_id: { in: childIds } }, orderBy: { id: 'desc' }, take: 6, include: { child: true } }),
    prisma.parentMemo.findMany({ where: { parent_id: id }, orderBy: { id: 'desc' }, take: 5, include: { child: true } }),
  ])

  return {
    id: user.id, full_name: user.full_name, email: user.email, phone: user.phone,
    ic_number: maskId(user.ic_number), role: user.role, status: user.status,
    must_change_pw: user.must_change_pw, last_login_at: user.last_login_at,
    created_at: user.created_at, has_card: !!user.nfc_uid,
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
})
