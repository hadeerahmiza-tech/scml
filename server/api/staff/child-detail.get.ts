import { requireStaff, isAdmin } from '~~/server/utils/auth'
import { prisma } from '~~/server/utils/prisma'
import { canSeeContact, guardianFor, pickupFor } from '~~/server/utils/visibility'
import { maskId } from '~~/server/utils/audit'

export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const id = Number(getQuery(event).id)
  const full = canSeeContact(actor)

  const child = await prisma.child.findUnique({
    where: { id },
    include: {
      classroom: true,
      centre: true,
      guardians: true,
      pickups: { orderBy: { priority: 'asc' } },
      attendance: { orderBy: { date: 'desc' }, take: 10, include: { temperatures: { orderBy: { id: 'desc' } } } },
    },
  })
  // An admin may still open a deactivated child's profile (e.g. to reactivate them).
  if (!child || (child.deleted_at && !isAdmin(actor))) throw createError({ statusCode: 404, message: 'Child not found.' })

  const [careToday, recentActivities, openMemos] = await Promise.all([
    prisma.careLog.findMany({ where: { child_id: id, deleted_at: null }, orderBy: { at: 'desc' }, take: 8 }),
    prisma.activityParticipant.findMany({
      where: { child_id: id }, take: 5, orderBy: { id: 'desc' },
      include: { activity: true },
    }),
    prisma.parentMemo.findMany({ where: { child_id: id, status: 'NEW', deleted_at: null }, orderBy: { id: 'desc' }, take: 5 }),
  ])

  const months = Math.floor((Date.now() - +child.dob) / (30.44 * 24 * 3600 * 1000))
  return {
    id: child.id, full_name: child.full_name, nickname: child.nickname,
    mykid_no: full ? maskId(child.mykid_no) : null,
    // In months, so the screen can say it in the viewer's language.
    dob: child.dob, age_months: months,
    gender: child.gender, program: child.program, classroom: child.classroom?.name ?? null,
    // The branch they are enrolled at now. Shown beside the classroom, because a transfer
    // changes both and the classroom name alone does not say where they went.
    branch: child.centre.name, centre_id: child.centre_id,
    status: child.status, enrolled_on: child.enrolled_on, source: full ? child.source : null,
    allergies: child.allergies, medical_notes: child.medical_notes,
    dietary_notes: child.dietary_notes, blood_type: child.blood_type,
    school_name: full ? child.school_name : null, school_session: full ? child.school_session : null,
    transport_mode: full ? child.transport_mode : null, address: full ? child.address : null,
    photo_consent: child.photo_consent, has_card: !!child.nfc_uid,
    photo_file_id: child.photo_file_id,
    can_see_contact: full,
    guardians: child.guardians.filter((g) => !g.is_emergency).map((g) => guardianFor(actor, g)),
    emergency: child.guardians.filter((g) => g.is_emergency).map((g) => guardianFor(actor, g)),
    pickups: child.pickups.map((p) => pickupFor(actor, p)),
    attendance: child.attendance.map((a) => ({
      date: a.date, check_in_at: a.check_in_at, check_out_at: a.check_out_at,
      check_in_method: a.check_in_method, picked_up_by: a.picked_up_by,
      absent_reason: a.absent_reason, edited: a.edited,
      temperature: a.temperatures[0] ? Number(a.temperatures[0].celsius) : null,
      is_fever: a.temperatures[0]?.is_fever ?? false,
    })),
    care: careToday.map((c) => ({ type: c.type, at: c.at, meal_slot: c.meal_slot, intake: c.intake, detail: c.detail })),
    activities: recentActivities.map((p) => ({ title: p.activity.title, date: p.activity.date, note: p.note })),
    openMemos: openMemos.map((m) => ({ type: m.type, body: m.body, for_date: m.for_date })),
  }
})
