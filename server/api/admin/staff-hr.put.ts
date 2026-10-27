import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'
import { resolveScope, assertManageableUser } from '~~/server/utils/centre'

/** Admin only — edit staff member's HR fields. */
export default defineEventHandler(async (event) => {
  const actor = requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)

  if (!id) throw createError({ statusCode: 400, message: 'User ID is required.' })
  // Includes the bank account salaries are paid into, so a person shared with another
  // branch is a super admin's to change.
  await assertManageableUser(await resolveScope(event), actor, id)

  const user = await prisma.user.findUnique({ where: { id } })
  if (!user) throw createError({ statusCode: 404, message: 'Person not found.' })
  if (user.role === 'PARENT') throw createError({ statusCode: 403, message: 'Cannot edit HR fields for parents.' })

  const before = user
  const after = await prisma.user.update({
    where: { id },
    data: {
      start_date: b.start_date ? new Date(b.start_date) : null,
      staff_number: b.staff_number?.trim() || null,
      kwsp_number: b.kwsp_number?.trim() || null,
      income_tax_number: b.income_tax_number?.trim() || null,
      bank_name: b.bank_name?.trim() || null,
      bank_account_number: b.bank_account_number?.trim() || null,
      has_kap_certificate: b.has_kap_certificate || false,
      spouse_name: b.spouse_name?.trim() || null,
      spouse_phone: b.spouse_phone?.trim() || null,
      spouse_relationship: b.spouse_relationship?.trim() || null,
      guardian_name: b.guardian_name?.trim() || null,
      guardian_phone: b.guardian_phone?.trim() || null,
      guardian_relationship: b.guardian_relationship?.trim() || null,
    },
  })

  const trackFields = {
    start_date: before.start_date,
    staff_number: before.staff_number,
    kwsp_number: before.kwsp_number,
    income_tax_number: before.income_tax_number,
    bank_name: before.bank_name,
    bank_account_number: before.bank_account_number,
    has_kap_certificate: before.has_kap_certificate,
    spouse_name: before.spouse_name,
    spouse_phone: before.spouse_phone,
    spouse_relationship: before.spouse_relationship,
    guardian_name: before.guardian_name,
    guardian_phone: before.guardian_phone,
    guardian_relationship: before.guardian_relationship,
  }

  const afterFields = {
    start_date: after.start_date,
    staff_number: after.staff_number,
    kwsp_number: after.kwsp_number,
    income_tax_number: after.income_tax_number,
    bank_name: after.bank_name,
    bank_account_number: after.bank_account_number,
    has_kap_certificate: after.has_kap_certificate,
    spouse_name: after.spouse_name,
    spouse_phone: after.spouse_phone,
    spouse_relationship: after.spouse_relationship,
    guardian_name: after.guardian_name,
    guardian_phone: after.guardian_phone,
    guardian_relationship: after.guardian_relationship,
  }

  const d = diff(trackFields, afterFields)
  if (Object.keys(d.after).length) {
    await record(event, {
      action: 'STAFF_HR_UPDATED', entity: 'User', entityId: id,
      entityLabel: after.full_name, before: d.before, after: d.after,
    })
  }

  return { ok: true }
})
