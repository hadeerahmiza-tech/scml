import { prisma } from '../utils/prisma'
import { today, malaysianDate } from '../utils/time'
import { notify, parentsForChild, adminsFor } from './notify'
import { reentryPolicy } from '../utils/settings'
import { allCentres } from '../utils/prisma.unscoped'
// Imported explicitly: Nitro auto-imports server/utils only, not the app-side utils/ dir.
import { childTopName } from '../../utils/name'
import { normaliseCardUid } from '../utils/cardUid'
import { assessOvertime } from './overtime'
export { today }

/**
 * One service for all three trigger paths (device / manual / simulator).
 * Nothing may bypass this: the paths differ only in `method` and who recorded it.
 */
/**
 * A card tapped again this soon after checking in is taken as "already in", not "going
 * home". Long enough that a child playing with the reader after arriving does not raise a
 * pickup request; a child who really leaves sooner is checked out by staff on the board.
 */
// A second tap after this opens check-out ("who is collecting?"); before it, the tap only
// says "already checked in", so a card held twice at the door does not open check-out.
export const DUPLICATE_WINDOW_MS = 15 * 60 * 1000


export async function feverThreshold() {
  const s = await prisma.setting.findUnique({ where: { key: 'fever_threshold' } })
  return Number(s?.value ?? 37.5)
}

export type ScanResult =
  | 'CHECK_IN_COMPLETE' | 'NEED_TEMP' | 'CHECK_OUT' | 'PENDING_PICKUP' | 'DUPLICATE' | 'ALREADY_OUT' | 'UNKNOWN_CARD' | 'ERROR'

/**
 * Only children and staff tap in. A card on a guardian or pickup person's record does
 * nothing here: collecting a child is always recorded by a member of staff, who sees on
 * screen who is allowed to collect — a card on its own cannot know that.
 */
export async function resolveCard(uid: string) {
  const u = normaliseCardUid(uid)
  if (!u) return { kind: 'UNKNOWN' as const }
  const child = await prisma.child.findUnique({ where: { nfc_uid: u }, include: { classroom: true } })
  if (child) return { kind: 'CHILD' as const, child }

  // A staff member's own card — a wellness tap, not attendance or a collection.
  const staff = await prisma.user.findUnique({ where: { nfc_uid: u } })
  if (staff && staff.status === 'ACTIVE') return { kind: 'STAFF' as const, userId: staff.id }

  return { kind: 'UNKNOWN' as const }
}

export async function handleScan(opts: {
  uid?: string
  childId?: number
  method: 'NFC' | 'MANUAL' | 'SIMULATED'
  userId?: number | null
  deviceId?: number | null
  pickedUpBy?: string | null
  /** false when the caller tells the parents itself (a child sent home with a fever) */
  notifyParents?: boolean
  /**
   * When the card was really tapped, for a tap the kiosk saved while the internet was down
   * and sends now. Arrival, going-home and coming-back requests take this time, not the
   * moment it arrived. Recording who collected a child is always now: staff do that.
   */
  at?: Date
  /** The tap was saved offline and sent later (marks the check-in `was_queued`). */
  queued?: boolean
}) {
  const tappedAt = opts.at ?? new Date()
  let child: any = null
  if (opts.childId) {
    child = await prisma.child.findUnique({ where: { id: opts.childId }, include: { classroom: true } })
  } else if (opts.uid) {
    const card = await resolveCard(opts.uid)
    // A staff card is a wellness tap, handled entirely separately from attendance.
    // Dynamic import avoids a circular import with the staff-wellness service.
    if (card.kind === 'STAFF') {
      const { handleStaffTap } = await import('./staffWellness')
      const res = await handleStaffTap({
        userId: card.userId, method: opts.method === 'SIMULATED' ? 'SIMULATED' : 'NFC', deviceId: opts.deviceId,
      })
      return res as any
    }
    if (card.kind === 'CHILD') child = card.child
  }

  if (!child) return { result: 'UNKNOWN_CARD' as ScanResult, display: 'Card not registered', led: 'RED' }

  const date = opts.at ? malaysianDate(opts.at) : today()
  let att = await prisma.attendance.findUnique({ where: { child_id_date: { child_id: child.id, date } } })

  // --- check in ---
  if (!att || !att.check_in_at) {
    att = att
      ? await prisma.attendance.update({
          where: { id: att.id },
          data: { check_in_at: tappedAt, check_in_method: opts.method, check_in_by: opts.userId ?? null, check_in_device: opts.deviceId ?? null, absent_reason: null, was_queued: !!opts.queued },
        })
      : await prisma.attendance.create({
          data: { child_id: child.id, centre_id: child.centre_id, date, check_in_at: tappedAt, check_in_method: opts.method, check_in_by: opts.userId ?? null, check_in_device: opts.deviceId ?? null, was_queued: !!opts.queued },
        }).catch(async (e) => {
          // Two check-ins for the same child at the same moment (a double tap, two
          // tablets): the first wins and this one reads the row it made.
          if (e?.code !== 'P2002') throw e
          return (await prisma.attendance.findUnique({ where: { child_id_date: { child_id: child.id, date } } }))!
        })
    return {
      result: 'NEED_TEMP' as ScanResult, attendance_id: att.id, child: pub(child),
      display: `Hi ${childTopName(child)}!`.slice(0, 32), led: 'YELLOW', beep: 1,
    }
  }

  // --- already checked out ---
  // A card cannot say why the child is back, so a tap only asks: the kiosk opens the
  // re-entry choice and staff record the reason (reenterChild). The result code stays
  // ALREADY_OUT so the reader's firmware needs no change.
  if (att.check_out_at) {
    if (opts.method !== 'MANUAL' && (await reentryPolicy()).enabled) {
      await prisma.attendance.update({ where: { id: att.id }, data: { reentry_requested_at: tappedAt } })
      return { result: 'ALREADY_OUT' as ScanResult, attendance_id: att.id, child: pub(child), display: 'See a teacher to come back in', led: 'YELLOW', beep: 1 }
    }
    return { result: 'ALREADY_OUT' as ScanResult, attendance_id: att.id, child: pub(child), display: 'Already checked out', led: 'RED' }
  }

  // --- duplicate tap guard applies to the device path only ---
  const since = +tappedAt - +att.check_in_at
  if (opts.method !== 'MANUAL' && since < DUPLICATE_WINDOW_MS) {
    // A temperature skipped at the door ("Later") is asked for again by the next tap.
    const needs_temp = !(await prisma.temperatureReading.count({ where: { attendance_id: att.id } }))
    return { result: 'DUPLICATE' as ScanResult, attendance_id: att.id, child: pub(child), display: 'Already checked in', led: 'YELLOW', needs_temp }
  }

  // --- going home: nobody leaves until staff record who is collecting them ---
  if (!opts.pickedUpBy) {
    const req = await prisma.attendance.update({ where: { id: att.id }, data: { pickup_requested_at: tappedAt } })
    return {
      result: 'PENDING_PICKUP' as ScanResult, attendance_id: req.id, child: pub(child),
      display: 'Who is collecting?', led: 'YELLOW', beep: 1,
    }
  }

  // --- check out ---
  const out = await prisma.attendance.update({
    where: { id: att.id },
    data: {
      check_out_at: new Date(), check_out_method: opts.method,
      check_out_by: opts.userId ?? null, picked_up_by: opts.pickedUpBy,
      pickup_requested_at: null,
    },
  })
  if (opts.notifyParents !== false) notifyPickup(child.id, childTopName(child), opts.pickedUpBy).catch(() => {})
  // Collected after closing: the branch's admins decide whether to charge it.
  await assessOvertime(out.id)
  return { result: 'CHECK_OUT' as ScanResult, attendance_id: out.id, child: pub(child), display: `Bye ${childTopName(child)}!`.slice(0, 32), led: 'GREEN', beep: 2 }
}

/** English names of the built-in reasons, for notifications and exports (the app translates). */
export const REENTRY_REASON_EN: Record<string, string> = {
  CLINIC: 'Clinic appointment',
  LUNCH_WITH_PARENT: 'Lunch with parent',
  FAMILY_MATTER: 'Family matter',
  OUTSIDE_ACTIVITY: 'Outside activity',
}
export const reentryReasonText = (reason: string, note?: string | null) =>
  reason === 'OTHER' ? (note || 'Other') : [REENTRY_REASON_EN[reason] ?? reason, note].filter(Boolean).join(' — ')

/**
 * A child checked out earlier today comes back — after a clinic appointment, lunch with a
 * parent. Always with a reason: one of the presets in Settings, or OTHER with one typed.
 *
 * The check-out they came back from moves into AttendanceReentry and the day's row is
 * reopened, so they are simply "in" again and go home through the usual check-out later.
 */
export async function reenterChild(opts: {
  childId: number
  reason: string
  note?: string | null
  method: 'NFC' | 'MANUAL' | 'SIMULATED'
  userId?: number | null
  /** A temperature is being taken on the way back in (the caller records it). */
  hasTemperature?: boolean
}) {
  const policy = await reentryPolicy()
  if (!policy.enabled)
    throw createError({ statusCode: 403, message: 'Coming back in after check-out is switched off. A super admin can turn it on in Settings.' })

  const reason = String(opts.reason || '').trim()
  const note = String(opts.note || '').trim().slice(0, 500) || null
  if (!reason) throw createError({ statusCode: 400, message: 'Choose a reason for coming back in.' })
  if (reason === 'OTHER') {
    if (!note || note.length < 3) throw createError({ statusCode: 400, message: 'Type the reason for coming back in.' })
  } else if (!policy.reasons.includes(reason)) {
    throw createError({ statusCode: 400, message: 'That reason is not on the list. Choose another, or type one under Other.' })
  }

  // Scoped: a child at another branch is not found.
  const child = await prisma.child.findUnique({ where: { id: opts.childId }, include: { classroom: true } })
  if (!child) throw createError({ statusCode: 404, message: 'Child not found.' })
  const date = today()
  const att = await prisma.attendance.findUnique({ where: { child_id_date: { child_id: child.id, date } } })
  if (!att?.check_out_at)
    throw createError({ statusCode: 400, message: `${childTopName(child)} is not checked out.` })
  // A child whose last reading was a fever (often one sent home with it) comes back in only
  // with a new reading, so nobody lets a sick child back in on an old number.
  const lastTemp = await prisma.temperatureReading.findFirst({ where: { attendance_id: att.id }, orderBy: { id: 'desc' } })
  if (lastTemp?.is_fever && !opts.hasTemperature)
    throw createError({
      statusCode: 400,
      message: `${childTopName(child)} had a fever (${Number(lastTemp.celsius).toFixed(1)} °C). Take their temperature before letting them back in.`,
    })

  // Both writes or neither. The guard on check_out_at means two staff pressing at once
  // cannot each reopen the day: the second finds nothing left to reopen.
  const db = allCentres('the child and their attendance were found through the branch-scoped client above')
  const trip = await db.$transaction(async (tx) => {
    const reopened = await tx.attendance.updateMany({
      where: { id: att.id, check_out_at: att.check_out_at },
      data: {
        check_out_at: null, check_out_method: null, check_out_by: null, check_out_device: null,
        picked_up_by: null, pickup_requested_at: null, reentry_requested_at: null,
        // A new visit: if the reading on the way back in is still a fever, staff decide again.
        fever_decision: null, fever_decided_by: null, fever_decided_at: null,
      },
    })
    if (!reopened.count)
      throw createError({ statusCode: 409, message: `${childTopName(child)} has already been let back in.` })
    return tx.attendanceReentry.create({
      data: {
        attendance_id: att.id,
        left_at: att.check_out_at!, left_method: att.check_out_method, left_by: att.check_out_by,
        picked_up_by: att.picked_up_by,
        returned_by: opts.userId ?? null, method: opts.method,
        reason, reason_note: note,
      },
    })
  })

  notifyReturn(child.id, childTopName(child), reentryReasonText(reason, note)).catch(() => {})
  return {
    result: 'REENTERED' as const, attendance_id: att.id, reentry_id: trip.id, child: pub(child),
    left_at: trip.left_at, returned_at: trip.returned_at, reason, reason_note: note,
  }
}

async function notifyReturn(childId: number, childName: string, reasonText: string) {
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' })
  await notify(await parentsForChild(childId), {
    title: `${childName} is back at the centre`,
    body: `Came back in at ${time}. Reason: ${reasonText}.`,
    link: '/parent', kind: 'ATTENDANCE', entity: 'Attendance', entityId: childId,
  })
}

/**
 * Whether a typed body temperature can be saved, and whether it is out of the normal range.
 *
 * 34.0–42.0 °C is normal. Outside it, staff are warned to check again and call the
 * supervisor; if they still save it (`allowOutOfRange`), it is kept and marked. Below 30
 * or above 45 is not a body temperature at all (365 for 36.5) and is never saved.
 */
export function checkCelsius(celsius: number, allowOutOfRange = false): boolean {
  if (!(celsius >= 30 && celsius <= 45))
    throw createError({ statusCode: 400, message: 'That is not a body temperature. Enter a reading between 30.0 and 45.0 °C.' })
  const outOfRange = celsius < 34 || celsius > 42
  if (outOfRange && !allowOutOfRange)
    throw createError({ statusCode: 400, message: 'Temperature must be between 34.0 and 42.0 °C.' })
  return outOfRange
}

export async function recordTemperature(opts: {
  attendanceId?: number
  uid?: string
  celsius: number
  method: 'SENSOR' | 'MANUAL'
  context?: string
  userId?: number | null
  deviceId?: number | null
  /** staff saw the out-of-range warning and saved it anyway */
  allowOutOfRange?: boolean
}) {
  let attId = opts.attendanceId
  if (!attId && opts.uid) {
    const u = normaliseCardUid(opts.uid)
    const child = u ? await prisma.child.findUnique({ where: { nfc_uid: u } }) : null
    if (!child) throw createError({ statusCode: 404, message: 'That card is not registered to a child.' })
    const att = await prisma.attendance.findUnique({ where: { child_id_date: { child_id: child.id, date: today() } } })
    if (!att) throw createError({ statusCode: 400, message: 'That child has not checked in yet today.' })
    attId = att.id
  }
  if (!attId) throw createError({ statusCode: 400, message: 'No check-in to attach this temperature to.' })
  const out_of_range = checkCelsius(opts.celsius, !!opts.allowOutOfRange)

  const threshold = await feverThreshold()
  const is_fever = opts.celsius >= threshold
  const reading = await prisma.temperatureReading.create({
    data: {
      attendance_id: attId, celsius: opts.celsius, method: opts.method,
      context: opts.context || 'CHECK_IN', is_fever, out_of_range,
      taken_by: opts.userId ?? null, device_id: opts.deviceId ?? null,
    },
  })
  // Saved after the warning: the branch's admins hear of it at once, like a fever.
  if (out_of_range) {
    const att = await prisma.attendance.findUnique({ where: { id: attId }, include: { child: true } })
    if (att) {
      const high = opts.celsius > 42
      await notify(await adminsFor([att.centre_id]), {
        title: `Temperature too ${high ? 'high' : 'low'} — ${att.child.full_name}`,
        body: `${opts.celsius.toFixed(1)} °C recorded, outside 34.0–42.0 °C. Check the temperature again.`,
        kind: 'URGENT', entity: 'TemperatureReading', entityId: reading.id,
      })
    }
  }
  // A new fever is a new question: whatever staff decided about an earlier one (stay, or
  // go home) does not answer it. The kiosk asks again until someone decides.
  if (is_fever) {
    await prisma.attendance.update({
      where: { id: attId },
      data: { fever_decision: null, fever_decided_by: null, fever_decided_at: null },
    })
  }

  // A friendly greeting for the kiosk screen — never shown instead of a fever
  // warning, only alongside a normal reading. On their birthday it is that, and only that.
  let greeting: string | undefined
  let birthday = false
  if (!is_fever && !out_of_range) {
    const att = await prisma.attendance.findUnique({ where: { id: attId }, include: { child: true } })
    if (att) {
      birthday = isBirthday(att.child.dob, att.date)
      if (birthday) greeting = `Happy Birthday, ${childTopName(att.child)}!`
      else {
        const { pickGreeting } = await import('./greeting')
        greeting = await pickGreeting(childTopName(att.child), opts.celsius)
      }
    }
  }

  return {
    result: 'CHECK_IN_COMPLETE' as ScanResult, attendance_id: attId, is_fever, out_of_range, celsius: opts.celsius,
    display: is_fever ? `FEVER ${opts.celsius}C` : `OK ${opts.celsius}C`,
    led: is_fever ? 'RED' : 'GREEN', reading_id: reading.id, greeting, birthday,
  }
}

/**
 * Whether `day` is the anniversary of `dob`. Both are date-only columns, stored as UTC
 * midnight, so their UTC month and day are the calendar ones. A 29 February birthday is
 * kept on 28 February in a year that has no 29th.
 */
export function isBirthday(dob: Date, day: Date) {
  const m = dob.getUTCMonth(), d = dob.getUTCDate()
  if (m === day.getUTCMonth() && d === day.getUTCDate()) return true
  const y = day.getUTCFullYear()
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  return m === 1 && d === 29 && !leap && day.getUTCMonth() === 1 && day.getUTCDate() === 28
}

/** The parents hear why their child is coming home early, not just that they were collected. */
export async function notifySentHomeWithFever(childId: number, childName: string, celsius: number, collectorName: string) {
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' })
  await notify(await parentsForChild(childId), {
    title: `${childName} was sent home with a fever`,
    body: `Temperature ${celsius.toFixed(1)} °C. Collected by ${collectorName} at ${time}. Get well soon, ${childName}!`,
    link: '/parent', kind: 'URGENT', entity: 'Attendance', entityId: childId,
  })
}

async function notifyPickup(childId: number, childName: string, collectorName: string | null) {
  const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' })
  const who = collectorName || 'Staff'
  await notify(await parentsForChild(childId), {
    title: `${childName} has been picked up`,
    body: `Picked up by ${who} at ${time}.`,
    link: '/parent', kind: 'ATTENDANCE', entity: 'Attendance', entityId: childId,
  })
}

const pub = (c: any) => ({ id: c.id, display_name: childTopName(c), full_name: c.full_name, classroom: c.classroom?.name, allergies: c.allergies })

/** Today's board for the kiosk and the register — one classroom, several, or all. */
export async function board(classroomIds?: number | number[]) {
  const date = today()
  const rooms = classroomIds == null ? null : [classroomIds].flat()
  const children = await prisma.child.findMany({
    where: { deleted_at: null, status: 'ACTIVE', ...(rooms ? { classroom_id: { in: rooms } } : {}) },
    orderBy: { full_name: 'asc' }, include: { classroom: true },
  })
  const atts = await prisma.attendance.findMany({
    where: { date, child_id: { in: children.map(c => c.id) } },
    include: { temperatures: { orderBy: { id: 'desc' } }, reentries: { orderBy: { id: 'asc' } } },
  })
  const byChild = new Map(atts.map(a => [a.child_id, a]))
  return children.map(c => {
    const a = byChild.get(c.id)
    const temp = a?.temperatures?.[0]
    let state: 'NOT_IN' | 'NEED_TEMP' | 'IN' | 'OUT' | 'ABSENT' = 'NOT_IN'
    if (a?.absent_reason) state = 'ABSENT'
    else if (a?.check_out_at) state = 'OUT'
    else if (a?.check_in_at) state = a.temperatures.length ? 'IN' : 'NEED_TEMP'
    return {
      id: c.id, name: c.full_name, nickname: childTopName(c),
      classroom: c.classroom?.name, classroom_id: c.classroom_id ?? null,
      allergies: c.allergies, nfc_uid: c.nfc_uid,
      photo_file_id: c.photo_file_id,
      state, attendance_id: a?.id ?? null,
      check_in_at: a?.check_in_at ?? null, check_out_at: a?.check_out_at ?? null,
      check_in_method: a?.check_in_method ?? null, check_out_method: a?.check_out_method ?? null,
      edited: a?.edited ?? false, absent_reason: a?.absent_reason ?? null,
      picked_up_by: a?.picked_up_by ?? null,
      // The child has tapped to go home and is waiting for staff to record who collects them.
      pickup_requested_at: !a?.check_out_at ? (a?.pickup_requested_at ?? null) : null,
      // A child already checked out has tapped again, waiting for staff to let them back in.
      reentry_requested_at: a?.check_out_at ? (a?.reentry_requested_at ?? null) : null,
      // Times they went out and came back today, earliest first.
      reentries: (a?.reentries ?? []).map((r) => ({
        left_at: r.left_at, returned_at: r.returned_at, picked_up_by: r.picked_up_by,
        reason: r.reason, reason_note: r.reason_note,
      })),
      temperature: temp ? Number(temp.celsius) : null, is_fever: temp?.is_fever ?? false,
      temp_out_of_range: temp?.out_of_range ?? false,
      // ALLOWED / SENT_HOME once staff have answered the fever pop-up; null while it waits.
      fever_decision: a?.fever_decision ?? null,
    }
  })
}

/**
 * Of these children, the ones who checked in on `date` (checked out since still counts —
 * they were here that day). Activities, care logs and observations only ever apply to a
 * child who came in, so every one of those paths asks this rather than the roll.
 */
export async function checkedInOn(childIds: number[], date: Date) {
  if (!childIds.length) return []
  const rows = await prisma.attendance.findMany({
    where: { child_id: { in: childIds }, date, check_in_at: { not: null } },
    select: { child_id: true },
  })
  return rows.map((r) => r.child_id)
}

/** Refuse unless every child checked in on `date`, naming the ones who did not. */
export async function assertCheckedInOn(childIds: number[], date: Date) {
  const inIds = new Set(await checkedInOn(childIds, date))
  const missing = childIds.filter((id) => !inIds.has(id))
  if (!missing.length) return
  const kids = await prisma.child.findMany({ where: { id: { in: missing } }, select: { full_name: true, nickname: true } })
  throw createError({
    statusCode: 400,
    message: `${kids.map((k) => k.nickname || k.full_name).join(', ')} did not check in on that day.`,
  })
}
