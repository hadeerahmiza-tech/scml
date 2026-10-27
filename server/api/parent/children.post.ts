import { requireParent } from '~~/server/utils/scope'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { notify, adminsFor } from '~~/server/services/notify'
import { allCentres } from '~~/server/utils/prisma.unscoped'
import { ensureParentHome } from '~~/server/utils/centre'

/**
 * The third way a child reaches the system: the parent fills in their own details.
 * The record is created PENDING with no classroom — an admin places them.
 */
export default defineEventHandler(async (event) => {
  const actor = await requireParent(event)
  const b = await readBody(event)
  const need = (k: string, label: string) => { if (!b[k]) throw createError({ statusCode: 400, message: `${label} is required.` }) }
  need('full_name', 'Your child’s full name'); need('mykid_no', 'MyKid'); need('dob', 'Date of birth'); need('gender', 'Gender')

  // MyKid is unique across every branch, so the check must see every branch: a child
  // registered at the other one would otherwise slip past it and fail on the insert.
  const anyBranch = allCentres('MyKid is unique across every branch, and the registering family may have no branch yet')
  const dup = await anyBranch.child.findUnique({ where: { mykid_no: String(b.mykid_no).trim() } })
  if (dup) throw createError({
    statusCode: 409,
    message: 'A child with that MyKid is already registered at the centre. Please speak to the office.',
  })
  const dob = new Date(b.dob)
  if (Number.isNaN(dob.getTime())) throw createError({ statusCode: 400, message: 'Enter a valid date of birth.' })
  if (dob > new Date()) throw createError({ statusCode: 400, message: 'Date of birth cannot be in the future.' })
  if (!['MALE', 'FEMALE'].includes(b.gender)) throw createError({ statusCode: 400, message: 'Choose a gender.' })

  // A new child joins the parent's home branch — the one the admin who created their
  // account runs, and which only a super admin moves. An account from before home branches
  // existed falls back to their eldest child's branch, and one with neither says where.
  const [home, eldest] = await Promise.all([
    anyBranch.userCentre.findFirst({
      where: { user_id: actor.id }, orderBy: [{ is_primary: 'desc' }, { id: 'asc' }], select: { centre_id: true },
    }),
    anyBranch.child.findFirst({
      where: { guardians: { some: { user_id: actor.id } }, deleted_at: null, status: 'ACTIVE' },
      orderBy: { dob: 'asc' }, select: { centre_id: true },
    }),
  ])
  const centreId = home?.centre_id ?? eldest?.centre_id ?? (b.centre_id ? Number(b.centre_id) : null)
  if (!centreId) throw createError({ statusCode: 400, message: 'Choose which centre you are applying to.' })
  const centre = await anyBranch.centre.findFirst({ where: { id: centreId, is_active: true } })
  if (!centre) throw createError({ statusCode: 400, message: 'That centre is not taking registrations.' })

  // Written on the raw client: the branch was settled just above, and a family new to us
  // has no branch in its scope until this child exists.
  const child = await anyBranch.child.create({
    data: {
      centre_id: centreId,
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

  await ensureParentHome(actor.id, centreId)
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

  const admins = await adminsFor(child.centre_id)
  await notify(admins, {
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
