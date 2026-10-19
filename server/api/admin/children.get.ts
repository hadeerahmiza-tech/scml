import { requireStaff } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { maskId } from '~~/server/utils/audit'
import { canSeeContact } from '~~/server/utils/visibility'
import { myClassroomIds } from '~~/server/utils/scope'

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const q = getQuery(event)
  const where: any = q.includeInactive ? {} : { deleted_at: null }
  const mine = await myClassroomIds(actor)
  if (mine) where.classroom_id = { in: mine }        // a teacher never sees other classes
  if (q.classroomId) {
    if (mine && !mine.includes(Number(q.classroomId)))
      throw createError({ statusCode: 403, message: 'That classroom is not one of yours.' })
    where.classroom_id = Number(q.classroomId)
  }
  // Registrations awaiting placement live on /admin/approvals, not in the roll.
  where.status = q.status ? q.status : { not: 'PENDING' }
  if (q.q) where.OR = [
    { full_name: { contains: String(q.q) } },
    { nickname: { contains: String(q.q) } },
    { mykid_no: { contains: String(q.q) } },
  ]
  const children = await prisma.child.findMany({
    where, orderBy: { full_name: 'asc' },
    include: { classroom: true, centre: true, guardians: { where: { is_primary: true }, take: 1 } },
  })
  const full = canSeeContact(actor)
  return children.map((c) => {
    // Drop the raw guardian rows entirely — they carry phone, email and IC. The centre
    // row goes too: the roll needs the branch's name, not the whole record.
    const { mykid_no, guardians, centre, ...rest } = c
    return {
      ...rest,
      // A teacher never receives the ID number or a family phone number.
      mykid_no: full ? maskId(mykid_no) : null,
      age: ageLabel(c.dob),
      age_months: ageMonths(c.dob),
      primary_guardian: c.guardians[0]?.name || null,
      primary_guardian_relationship: c.guardians[0]?.relationship || null,
      guardian_phone: full ? (c.guardians[0]?.phone || null) : null,
      can_see_contact: full,
      // Which branch they are enrolled at. Only ever more than one value for someone who
      // covers both, but without it a merged roll gives no way to tell two branches apart.
      branch: centre.name,
    }
  })
})

function ageMonths(dob: Date) {
  const now = new Date()
  let m = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth())
  if (now.getDate() < dob.getDate()) m--
  return m
}

function ageLabel(dob: Date) {
  const m = ageMonths(dob)
  const y = Math.floor(m / 12), r = m % 12
  return y ? `${y}y ${r}m` : `${r}m`
}
