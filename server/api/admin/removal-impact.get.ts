import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { resolveScope, assertUserInScope } from '~~/server/utils/centre'

/**
 * What a permanent removal would destroy, so the confirmation can say it plainly instead
 * of asking someone to trust the word "permanently".
 *
 * Removing a child cascades into twelve tables, including invoices and the payments
 * against them, and their part in any incident report. That is fine for a profile entered
 * by mistake and serious for a child who has been billed — hence `needs_super_admin`,
 * which the UI uses to explain why the button is not theirs to press.
 */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const q = getQuery(event)
  const id = Number(q.id)
  const entity = String(q.entity || 'child')
  if (!id) throw createError({ statusCode: 400, message: 'An ID is required.' })

  if (entity === 'child') {
    // findUnique is branch-filtered, so another branch's child simply is not found.
    const child = await prisma.child.findUnique({
      where: { id },
      select: { id: true, full_name: true, nickname: true, student_id: true, status: true, deleted_at: true },
    })
    if (!child) throw createError({ statusCode: 404, message: 'That child was not found.' })

    const [invoices, payments, attendance, incidents, careLogs, observations, memos, photos, guardians, feePlans] =
      await Promise.all([
        prisma.invoice.count({ where: { child_id: id } }),
        prisma.payment.count({ where: { invoice: { child_id: id } } }),
        prisma.attendance.count({ where: { child_id: id } }),
        prisma.incidentParty.count({ where: { child_id: id } }),
        prisma.careLog.count({ where: { child_id: id } }),
        prisma.observation.count({ where: { child_id: id } }),
        prisma.parentMemo.count({ where: { child_id: id } }),
        prisma.photoTag.count({ where: { child_id: id } }),
        prisma.childGuardian.count({ where: { child_id: id } }),
        prisma.feePlan.count({ where: { child_id: id } }),
      ])

    const billed = await prisma.invoice.aggregate({
      where: { child_id: id }, _sum: { total: true, paid_amount: true },
    })

    return {
      entity: 'child',
      label: child.nickname || child.full_name,
      full_name: child.full_name,
      deactivated: !!child.deleted_at,
      counts: { invoices, payments, attendance, incidents, careLogs, observations, memos, photos, guardians, feePlans },
      billed_total: Number(billed._sum.total ?? 0),
      paid_total: Number(billed._sum.paid_amount ?? 0),
      // Money and safeguarding are the two kinds of record that must not quietly vanish.
      needs_super_admin: invoices > 0 || payments > 0 || incidents > 0,
      // Nothing attached at all: a profile entered by mistake, safe to erase.
      clean: !invoices && !payments && !attendance && !incidents && !careLogs && !observations && !memos && !photos,
    }
  }

  if (entity === 'user') {
    const scope = await resolveScope(event)
    await assertUserInScope(scope, id)
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, full_name: true, email: true, role: true, deleted_at: true },
    })
    if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })

    const [guardianships, announcements, memos, wellness, notifications] = await Promise.all([
      prisma.childGuardian.count({ where: { user_id: id } }),
      prisma.announcement.count({ where: { created_by: id } }),
      prisma.parentMemo.count({ where: { parent_id: id } }),
      prisma.staffWellnessCheck.count({ where: { user_id: id } }),
      prisma.notification.count({ where: { user_id: id } }),
    ])

    return {
      entity: 'user',
      label: user.full_name,
      email: user.email,
      role: user.role,
      deactivated: !!user.deleted_at,
      counts: { guardianships, announcements, memos, wellness, notifications },
      // A parent's removal unlinks them from their children; the children stay.
      needs_super_admin: user.role === 'SUPER_ADMIN' || announcements > 0,
      clean: !guardianships && !announcements && !memos && !wellness,
    }
  }

  throw createError({ statusCode: 400, message: 'Unknown kind of record.' })
})
