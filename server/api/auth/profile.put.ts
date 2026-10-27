import { readActor } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'

/** Everyone may edit their own name and phone. Staff can also edit their HR fields. Email and role are an admin's job. */
export default defineEventHandler(async (event) => {
  const actor = readActor(event)
  if (!actor) throw createError({ statusCode: 401, message: 'Not signed in.' })
  const b = await readBody(event)
  if (!b.full_name?.trim()) throw createError({ statusCode: 400, message: 'Your name cannot be empty.' })

  const before = await prisma.user.findUnique({ where: { id: actor.id } })

  // Only fields actually sent are touched: one left out means "leave it alone", and an
  // empty string means "clear it".
  const text = (k: string) => (k in b ? (String(b[k] ?? '').trim() || null) : undefined)
  const updateData: any = { full_name: b.full_name.trim(), phone: text('phone') }
  const trackFields: any = { full_name: before?.full_name, phone: before?.phone }

  if (actor.role !== 'PARENT') {
    updateData.nickname = text('nickname')
    trackFields.nickname = before?.nickname
    updateData.start_date = 'start_date' in b ? (b.start_date ? new Date(b.start_date) : null) : undefined
    updateData.staff_number = text('staff_number')
    updateData.kwsp_number = text('kwsp_number')
    updateData.income_tax_number = text('income_tax_number')
    updateData.bank_name = text('bank_name')
    updateData.bank_account_number = text('bank_account_number')
    updateData.has_kap_certificate = 'has_kap_certificate' in b ? !!b.has_kap_certificate : undefined
    updateData.spouse_name = text('spouse_name')
    updateData.spouse_phone = text('spouse_phone')
    updateData.spouse_relationship = text('spouse_relationship')
    updateData.guardian_name = text('guardian_name')
    updateData.guardian_phone = text('guardian_phone')
    updateData.guardian_relationship = text('guardian_relationship')

    trackFields.start_date = before?.start_date
    trackFields.staff_number = before?.staff_number
    trackFields.kwsp_number = before?.kwsp_number
    trackFields.income_tax_number = before?.income_tax_number
    trackFields.bank_name = before?.bank_name
    trackFields.bank_account_number = before?.bank_account_number
    trackFields.has_kap_certificate = before?.has_kap_certificate
    trackFields.spouse_name = before?.spouse_name
    trackFields.spouse_phone = before?.spouse_phone
    trackFields.spouse_relationship = before?.spouse_relationship
    trackFields.guardian_name = before?.guardian_name
    trackFields.guardian_phone = before?.guardian_phone
    trackFields.guardian_relationship = before?.guardian_relationship
  }

  const after = await prisma.user.update({
    where: { id: actor.id },
    data: updateData,
  })

  const afterFields: any = { full_name: after.full_name, phone: after.phone }
  if (actor.role !== 'PARENT') {
    afterFields.nickname = after.nickname
    afterFields.start_date = after.start_date
    afterFields.staff_number = after.staff_number
    afterFields.kwsp_number = after.kwsp_number
    afterFields.income_tax_number = after.income_tax_number
    afterFields.bank_name = after.bank_name
    afterFields.bank_account_number = after.bank_account_number
    afterFields.has_kap_certificate = after.has_kap_certificate
    afterFields.spouse_name = after.spouse_name
    afterFields.spouse_phone = after.spouse_phone
    afterFields.spouse_relationship = after.spouse_relationship
    afterFields.guardian_name = after.guardian_name
    afterFields.guardian_phone = after.guardian_phone
    afterFields.guardian_relationship = after.guardian_relationship
  }

  const d = diff(trackFields, afterFields)
  if (Object.keys(d.after).length) {
    await record(event, {
      action: 'PROFILE_UPDATED', entity: 'User', entityId: actor.id,
      entityLabel: after.full_name, before: d.before, after: d.after,
    })
  }
  return { ok: true }
})
