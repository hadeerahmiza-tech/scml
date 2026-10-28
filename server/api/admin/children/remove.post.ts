import { requireAdmin, isSuperAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'

/**
 * Erase a child permanently. This is not the normal way to end an enrolment —
 * `children/status.put.ts` deactivates, keeps everything and can be undone. This is for a
 * profile that should never have existed: a duplicate, or one entered while testing.
 *
 * It cascades into twelve tables, including the child's invoices and the payments against
 * them, and their part in any incident report. So where there is billing or safeguarding
 * history it is a super admin's decision, and either way the audit log keeps a snapshot —
 * the only trace left once the row is gone.
 */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  const reason = String(b.reason || '').trim()

  if (!id) throw createError({ statusCode: 400, message: 'Child ID is required.' })
  if (reason.length < 5)
    throw createError({ statusCode: 400, message: 'Say why this is being removed — it is kept in the audit log.' })

  // Branch-filtered, so another branch's child is simply not found.
  const child = await prisma.child.findUnique({
    where: { id },
    include: { classroom: { select: { name: true } }, centre: { select: { name: true } } },
  })
  if (!child) throw createError({ statusCode: 404, message: 'That child was not found.' })

  const [invoices, payments, incidents, attendance] = await Promise.all([
    prisma.invoice.count({ where: { child_id: id } }),
    prisma.payment.count({ where: { invoice: { child_id: id } } }),
    prisma.incidentParty.count({ where: { child_id: id } }),
    prisma.attendance.count({ where: { child_id: id } }),
  ])
  const hasHistory = invoices > 0 || payments > 0 || incidents > 0

  if (hasHistory && !isSuperAdmin(actor))
    throw createError({
      statusCode: 403,
      message: `${child.nickname || child.full_name} has ${invoices} invoice(s), ${payments} payment(s) and ${incidents} incident record(s). Only a super admin can erase a child with billing or incident history — deactivate them instead to keep the records.`,
    })

  // The snapshot is the only record that will survive, so take it before anything goes.
  // Normalised through JSON because Prisma hands back Decimal and Date objects.
  const snapshot = JSON.parse(JSON.stringify({
    child: {
      id: child.id, full_name: child.full_name, nickname: child.nickname,
      student_id: child.student_id, dob: child.dob, gender: child.gender,
      status: child.status, program: child.program,
      classroom: child.classroom?.name ?? null, branch: child.centre?.name ?? null,
      enrolled_on: child.enrolled_on, allergies: child.allergies,
    },
    destroyed: { invoices, payments, incidents, attendance },
  }))

  await prisma.child.delete({ where: { id } })

  await record(event, {
    action: 'CHILD_REMOVED', severity: 'CRITICAL', entity: 'Child',
    entityId: id, entityLabel: child.full_name,
    before: snapshot, reason,
  })

  return { ok: true, destroyed: { invoices, payments, incidents, attendance } }
})
