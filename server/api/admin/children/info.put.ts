import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { record, diff } from '~~/server/utils/audit'

/** Admin only — edit a child's core info after creation. Classroom/program reassignment
 *  stays a separate action (moving classrooms has knock-on effects elsewhere). */
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const b = await readBody(event)
  const id = Number(b.id)
  if (!id) throw createError({ statusCode: 400, message: 'Child ID is required.' })
  if (!b.full_name?.trim()) throw createError({ statusCode: 400, message: "The child's name cannot be empty." })
  if (!b.dob) throw createError({ statusCode: 400, message: 'Date of birth is required.' })

  const child = await prisma.child.findUnique({ where: { id } })
  if (!child) throw createError({ statusCode: 404, message: 'Child not found.' })

  const dob = new Date(b.dob)
  if (dob > new Date()) throw createError({ statusCode: 400, message: 'Date of birth cannot be in the future.' })

  const data = {
    full_name: b.full_name.trim(), nickname: b.nickname?.trim() || null, dob, gender: b.gender || child.gender,
    allergies: b.allergies?.trim() || null, medical_notes: b.medical_notes?.trim() || null,
    dietary_notes: b.dietary_notes?.trim() || null, blood_type: b.blood_type?.trim() || null,
    school_name: b.school_name?.trim() || null, school_session: b.school_session?.trim() || null,
    transport_mode: b.transport_mode?.trim() || null, address: b.address?.trim() || null,
    photo_consent: !!b.photo_consent,
  }
  const after = await prisma.child.update({ where: { id }, data })

  const d = diff(
    { full_name: child.full_name, nickname: child.nickname, dob: child.dob, gender: child.gender,
      allergies: child.allergies, medical_notes: child.medical_notes, dietary_notes: child.dietary_notes,
      blood_type: child.blood_type, school_name: child.school_name, school_session: child.school_session,
      transport_mode: child.transport_mode, address: child.address, photo_consent: child.photo_consent },
    { full_name: after.full_name, nickname: after.nickname, dob: after.dob, gender: after.gender,
      allergies: after.allergies, medical_notes: after.medical_notes, dietary_notes: after.dietary_notes,
      blood_type: after.blood_type, school_name: after.school_name, school_session: after.school_session,
      transport_mode: after.transport_mode, address: after.address, photo_consent: after.photo_consent },
  )
  if (Object.keys(d.after).length) {
    await record(event, {
      action: 'CHILD_INFO_UPDATED', entity: 'Child', entityId: id,
      entityLabel: after.full_name, before: d.before, after: d.after,
    })
  }

  return { ok: true }
})
