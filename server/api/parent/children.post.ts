import { requireParent } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify } from '~~/server/services/notify'

/**
 * The third way a child reaches the system: the parent fills in their own details.
 * The record is created PENDING with no classroom — an admin places them.
 */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const b = await readBody(event)
  const need = (k: string, label: string) => { if (!b[k]) throw createError({ statusCode: 400, message: `${label} is required.` }) }
  need('full_name', 'Your child’s full name'); need('mykid_no', 'MyKid'); need('dob', 'Date of birth'); need('gender', 'Gender')

  const dup = await prisma.child.findUnique({ where: { mykid_no: String(b.mykid_no).trim() } })
  if (dup) throw createError({
    statusCode: 409,
    message: 'A child with that MyKid is already registered at the centre. Please speak to the office.',
  })
  const dob = new Date(b.dob)
  if (dob > new Date()) throw createError({ statusCode: 400, message: 'Date of birth cannot be in the future.' })

  const child = await prisma.child.create({
    data: {
      full_name: String(b.full_name).trim(),
      nickname: b.nickname?.trim() || String(b.full_name).trim().split(' ')[0],
      mykid_no: String(b.mykid_no).trim(), dob, gender: b.gender,
      program: null, classroom_id: null,          // an admin decides both
      status: 'PENDING', source: 'PARENT', submitted_by: actor.id,
      enrolled_on: b.enrolled_on ? new Date(b.enrolled_on) : new Date(),
      photo_consent: !!b.photo_consent,
      allergies: b.allergies || null, medical_notes: b.medical_notes || null,
      dietary_notes: b.dietary_notes || null, blood_type: b.blood_type || null,
    },
  })

  await prisma.childGuardian.create({
    data: {
      child_id: child.id, user_id: actor.id, name: actor.full_name,
      relationship: b.relationship || 'GUARDIAN', phone: b.phone || '',
      email: actor.email, is_primary: true, is_billing: true,
    },
  })
  if (b.emergency_name && b.emergency_phone) {
    await prisma.childGuardian.create({
      data: {
        child_id: child.id, name: b.emergency_name, phone: b.emergency_phone,
        relationship: b.emergency_relationship || 'OTHER', is_emergency: true,
      },
    })
  }

  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE', deleted_at: null } })
  await notify(admins.map((a) => a.id), {
    title: `New child to place — ${child.full_name}`,
    body: `${actor.full_name} registered their child. Assign a classroom to finish enrolment.`,
    link: '/admin/approvals', kind: 'APPROVAL', entity: 'Child', entityId: child.id,
  })
  await record(event, {
    action: 'CHILD_SUBMITTED_BY_PARENT', entity: 'Child', entityId: child.id,
    entityLabel: child.full_name, after: { source: 'PARENT', status: 'PENDING' },
  })
  return { ok: true, id: child.id, notified: admins.length }
})
