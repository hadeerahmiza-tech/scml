import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'

/** Admin only — parents/guardians recorded against a child but with no account to sign in with,
 *  which is what happens whenever a child is registered without an email for that parent. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const rows = await prisma.childGuardian.findMany({
    where: { user_id: null, is_emergency: false, child: { deleted_at: null } },
    include: { child: { include: { classroom: true } } },
    orderBy: [{ child: { full_name: 'asc' } }, { is_primary: 'desc' }],
  })
  return rows.map((g) => ({
    id: g.id, name: g.name, relationship: g.relationship, phone: g.phone, email: g.email,
    is_primary: g.is_primary,
    child: g.child.full_name, child_id: g.child_id, classroom: g.child.classroom?.name ?? null,
  }))
})
