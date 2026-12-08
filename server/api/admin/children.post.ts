import bcrypt from 'bcryptjs'
import { requireAdmin, startingPassword } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record } from '~~/server/utils/audit'
import { allCentres } from '~~/server/utils/prisma.unscoped'
import { resolveScope, isInScope, ensureParentHome } from '~~/server/utils/centre'
import { nextStudentId, sameChild } from '~~/server/services/studentId'
import { normaliseCardUid } from '~~/server/utils/cardUid'

/** Manual entry — the same records the importer produces, one at a time. */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const need = (k: string, label: string) => { if (!b[k]) throw createError({ statusCode: 400, message: `${label} is required.` }) }
  need('full_name', 'Full name'); need('dob', 'Date of birth')
  need('gender', 'Gender'); need('classroom_id', 'Classroom')
  const motherFilled = b.mother_name?.trim() && b.mother_phone?.trim()
  const fatherFilled = b.father_name?.trim() && b.father_phone?.trim()
  const guardianFilled = b.guardian_name?.trim() && b.guardian_phone?.trim()
  if (!motherFilled && !fatherFilled && !guardianFilled)
    throw createError({ statusCode: 400, message: 'Give the name and phone of at least one parent or guardian.' })

  const dob = new Date(b.dob)
  if (Number.isNaN(dob.getTime())) throw createError({ statusCode: 400, message: 'Enter a valid date of birth.' })
  if (dob > new Date()) throw createError({ statusCode: 400, message: 'Date of birth cannot be in the future.' })

  // A card UID is unique across the whole group, not per branch, so the check below
  // deliberately looks past the current branch — otherwise the clash would surface as a
  // raw database error instead of something readable.
  const anyBranch = allCentres('card UIDs are unique across every branch')
  const scope = await resolveScope(event)

  // The same full name and date of birth is almost certainly the same child. Say who and
  // where — with their student ID, so a child from another branch can be asked for rather
  // than entered again — and go ahead only once the admin confirms it is someone else.
  if (!b.confirm_new) {
    const [dup] = await sameChild(b.full_name, dob)
    if (dup) {
      const here = isInScope(scope, dup.centre_id)
      const duplicate = { student_id: dup.student_id, name: dup.full_name, branch: dup.centre.name, here, active: !dup.deleted_at }
      // A deactivated record here is better brought back than entered a second time.
      if (here && dup.deleted_at)
        throw createError({
          statusCode: 409,
          data: { reactivatable: true, kind: 'child', id: dup.id, name: dup.nickname || dup.full_name, duplicate },
          message: `${dup.full_name} (student ID ${dup.student_id}) was registered before and then deactivated. Reactivate them and update their details rather than entering them again.`,
        })
      throw createError({
        statusCode: 409,
        data: { duplicate },
        message: here
          ? `${dup.full_name} (student ID ${dup.student_id}) is already registered here with the same date of birth.`
          : `${dup.full_name} (student ID ${dup.student_id}) is already registered at ${dup.centre.name} with the same date of birth.`,
      })
    }
  }

  if (b.nfc_uid != null && String(b.nfc_uid).trim()) {
    const uid = normaliseCardUid(b.nfc_uid)
    if (!uid) throw createError({ statusCode: 400, message: 'A card UID is made of the digits 0–9 and letters A–F only.' })
    b.nfc_uid = uid
  } else b.nfc_uid = null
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

  const child = await prisma.child.create({
    data: {
      full_name: b.full_name.trim(), nickname: b.nickname?.trim() || b.full_name.trim().split(' ')[0],
      student_id: await nextStudentId(), dob, gender: b.gender, program: room.program, classroom_id: room.id,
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

  // Mother, father and/or another guardian (a grandparent, say), each optionally with their
  // own parent login; whichever was chosen as the primary contact gets is_primary/is_billing.
  const filled = [motherFilled && 'MOTHER', fatherFilled && 'FATHER', guardianFilled && 'GUARDIAN'].filter(Boolean)
  const primary = filled.includes(b.primary_parent) ? b.primary_parent : filled[0]
  const guardianRel = ['GUARDIAN', 'GRANDPARENT', 'OTHER'].includes(b.guardian_relationship) ? b.guardian_relationship : 'GUARDIAN'
  const parents = [
    { slot: 'MOTHER', role: 'MOTHER', name: b.mother_name, phone: b.mother_phone, email: b.mother_email },
    { slot: 'FATHER', role: 'FATHER', name: b.father_name, phone: b.father_phone, email: b.father_email },
    { slot: 'GUARDIAN', role: guardianRel, name: b.guardian_name, phone: b.guardian_phone, email: b.guardian_email },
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
          password_hash: bcrypt.hashSync(startingPassword('PARENT'), 10), must_change_pw: true,
        },
      })
      userId = u.id
      await ensureParentHome(u.id, child.centre_id)
    }
    const isPrimary = p.slot === primary
    await prisma.childGuardian.create({
      data: {
        child_id: child.id, user_id: userId, name: p.name,
        relationship: p.role, phone: p.phone,
        email: p.email || null,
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
    after: { student_id: child.student_id, classroom: room.name, program: room.program, source: 'manual', ...(b.confirm_new ? { confirmed_not_duplicate: true } : {}) },
  })
  return { ok: true, id: child.id, student_id: child.student_id }
})
