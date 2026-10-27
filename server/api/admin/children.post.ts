import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { allCentres } from '~~/server/utils/prisma.unscoped'
import { resolveScope, isInScope, ensureParentHome } from '~~/server/utils/centre'

/** Manual entry — the same records the importer produces, one at a time. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const need = (k: string, label: string) => { if (!b[k]) throw createError({ statusCode: 400, message: `${label} is required.` }) }
  need('full_name', 'Full name'); need('mykid_no', 'MyKid'); need('dob', 'Date of birth')
  need('gender', 'Gender'); need('classroom_id', 'Classroom')
  const motherFilled = b.mother_name?.trim() && b.mother_phone?.trim()
  const fatherFilled = b.father_name?.trim() && b.father_phone?.trim()
  if (!motherFilled && !fatherFilled) throw createError({ statusCode: 400, message: "Give at least the mother's or father's name and phone." })

  // MyKid and a card UID are unique across the whole group, not per branch, so these
  // checks deliberately look past the current branch — otherwise the clash would surface
  // as a raw database error instead of something readable.
  const anyBranch = allCentres('MyKid and card UID are unique across every branch')
  const scope = await resolveScope(event)

  const dup = await anyBranch.child.findUnique({
    where: { mykid_no: b.mykid_no },
    select: { id: true, full_name: true, nickname: true, centre_id: true, deleted_at: true },
  })
  if (dup) {
    if (!isInScope(scope, dup.centre_id))
      throw createError({ statusCode: 409, message: `MyKid ${b.mykid_no} is already registered at another branch.` })
    // A deactivated record still holds the MyKid, which used to be a dead end: the error
    // named a child who appears nowhere in the list. Offer to bring them back instead.
    if (dup.deleted_at)
      throw createError({
        statusCode: 409,
        data: { reactivatable: true, kind: 'child', id: dup.id, name: dup.nickname || dup.full_name },
        message: `${dup.nickname || dup.full_name} was registered before and then deactivated. Reactivate them and update their details rather than entering them again.`,
      })
    throw createError({ statusCode: 409, message: `MyKid ${b.mykid_no} already belongs to ${dup.full_name}.` })
  }

  if (b.nfc_uid) {
    const c = await anyBranch.child.findUnique({
      where: { nfc_uid: b.nfc_uid },
      select: { full_name: true, centre_id: true },
    })
    if (c)
      throw createError({
        statusCode: 409,
        message: isInScope(scope, c.centre_id)
          ? `That card is already assigned to ${c.full_name}.`
          : 'That card is already assigned to a child at another branch.',
      })
  }
  const room = await prisma.classroom.findUnique({ where: { id: Number(b.classroom_id) } })
  if (!room) throw createError({ statusCode: 400, message: 'That classroom does not exist.' })
  const dob = new Date(b.dob)
  if (dob > new Date()) throw createError({ statusCode: 400, message: 'Date of birth cannot be in the future.' })

  const child = await prisma.child.create({
    data: {
      full_name: b.full_name.trim(), nickname: b.nickname?.trim() || b.full_name.trim().split(' ')[0],
      mykid_no: b.mykid_no, dob, gender: b.gender, program: room.program, classroom_id: room.id,
      // Taken from the classroom rather than from whoever is signed in, so a super admin
      // can enrol at either branch and nobody can place a child in another branch's room.
      centre_id: room.centre_id,
      enrolled_on: b.enrolled_on ? new Date(b.enrolled_on) : new Date(),
      status: 'ACTIVE', nfc_uid: b.nfc_uid || null, photo_consent: !!b.photo_consent,
      allergies: b.allergies || null, medical_notes: b.medical_notes || null,
      dietary_notes: b.dietary_notes || null, blood_type: b.blood_type || null,
      address: b.address?.trim() || null,
    },
  })

  // Mother and/or father, each optionally with their own parent login; whichever was
  // chosen as the primary contact gets is_primary/is_billing.
  const primary = b.primary_parent === 'FATHER' ? 'FATHER' : 'MOTHER'
  const parents = [
    { role: 'MOTHER' as const, name: b.mother_name, phone: b.mother_phone, email: b.mother_email, ic: b.mother_ic },
    { role: 'FATHER' as const, name: b.father_name, phone: b.father_phone, email: b.father_email, ic: b.father_ic },
  ]
  for (const p of parents) {
    if (!p.name?.trim() || !p.phone?.trim()) continue
    let userId: number | null = null
    if (p.email) {
      const u = await prisma.user.upsert({
        where: { email: String(p.email).toLowerCase() },
        update: {},
        create: {
          email: String(p.email).toLowerCase(), full_name: p.name,
          role: 'PARENT', status: 'ACTIVE', phone: p.phone,
          // No password until an admin issues a one-off one (People → Fix now): a fixed
          // default would leave the account open to anyone who knows the email.
          password_hash: null, must_change_pw: true,
        },
      })
      userId = u.id
      await ensureParentHome(u.id, child.centre_id)
    }
    const isPrimary = p.role === primary
    await prisma.childGuardian.create({
      data: {
        child_id: child.id, user_id: userId, name: p.name,
        relationship: p.role, phone: p.phone,
        email: p.email || null, ic_number: p.ic || null,
        is_primary: isPrimary, is_billing: isPrimary,
      },
    })
  }
  if (b.emergency_name && b.emergency_phone) {
    await prisma.childGuardian.create({
      data: {
        child_id: child.id, name: b.emergency_name, phone: b.emergency_phone,
        relationship: b.emergency_relationship || 'OTHER', is_emergency: true,
      },
    })
  }

  await record(event, {
    action: 'CHILD_CREATED', entity: 'Child', entityId: child.id, entityLabel: child.full_name,
    after: { classroom: room.name, program: room.program, source: 'manual' },
  })
  return { ok: true, id: child.id }
})
