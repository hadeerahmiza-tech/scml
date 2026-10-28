import { requireAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
export default defineEventHandler(async (event) => {
  requireAdmin(event)
  const children = await prisma.child.findMany({
    where: { status: 'PENDING', deleted_at: null },
    orderBy: { created_at: 'asc' },
    include: { guardians: true },
  })
  const submitters = await prisma.user.findMany({
    where: { id: { in: children.map((c) => c.submitted_by!).filter(Boolean) } },
    select: { id: true, full_name: true, email: true, phone: true },
  })
  const byId = new Map(submitters.map((u) => [u.id, u]))
  const now = Date.now()
  return children.map((c) => ({
    id: c.id, full_name: c.full_name, nickname: c.nickname, student_id: c.student_id,
    dob: c.dob, gender: c.gender, allergies: c.allergies, medical_notes: c.medical_notes,
    dietary_notes: c.dietary_notes, blood_type: c.blood_type, photo_consent: c.photo_consent,
    source: c.source, created_at: c.created_at, centre_id: c.centre_id,
    ageMonths: Math.floor((now - +c.dob) / (30.44 * 24 * 3600 * 1000)),
    submitted_by: c.submitted_by ? byId.get(c.submitted_by) : null,
    guardians: c.guardians.map((g) => ({ name: g.name, relationship: g.relationship, phone: g.phone, email: g.email, emergency: g.is_emergency })),
  }))
})
