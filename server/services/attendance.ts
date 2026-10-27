import { prisma } from '../utils/prisma'
import { today } from '../utils/time'
import { notify, parentsForChild } from './notify'
// Imported explicitly: Nitro auto-imports server/utils only, not the app-side utils/ dir.
import { childTopName } from '../../utils/name'
export { today }

/**
 * One service for all three trigger paths (device / manual / simulator).
 * Nothing may bypass this: the paths differ only in `method` and who recorded it.
 */
export const DUPLICATE_WINDOW_MS = 2 * 60 * 1000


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
  const u = uid.toUpperCase()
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
}) {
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

  const date = today()
  let att = await prisma.attendance.findUnique({ where: { child_id_date: { child_id: child.id, date } } })

  // --- check in ---
  if (!att || !att.check_in_at) {
    att = att
      ? await prisma.attendance.update({
          where: { id: att.id },
          data: { check_in_at: new Date(), check_in_method: opts.method, check_in_by: opts.userId ?? null, check_in_device: opts.deviceId ?? null, absent_reason: null },
        })
      : await prisma.attendance.create({
          data: { child_id: child.id, centre_id: child.centre_id, date, check_in_at: new Date(), check_in_method: opts.method, check_in_by: opts.userId ?? null, check_in_device: opts.deviceId ?? null },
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
  if (att.check_out_at)
    return { result: 'ALREADY_OUT' as ScanResult, attendance_id: att.id, child: pub(child), display: 'Already checked out', led: 'RED' }

  // --- duplicate tap guard applies to the device path only ---
  const since = Date.now() - +att.check_in_at
  if (opts.method !== 'MANUAL' && since < DUPLICATE_WINDOW_MS)
    return { result: 'DUPLICATE' as ScanResult, attendance_id: att.id, child: pub(child), display: 'Already checked in', led: 'YELLOW' }

  // --- going home: nobody leaves until staff record who is collecting them ---
  if (!opts.pickedUpBy) {
    const req = await prisma.attendance.update({ where: { id: att.id }, data: { pickup_requested_at: new Date() } })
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
  notifyPickup(child.id, childTopName(child), opts.pickedUpBy).catch(() => {})
  return { result: 'CHECK_OUT' as ScanResult, attendance_id: out.id, child: pub(child), display: `Bye ${childTopName(child)}!`.slice(0, 32), led: 'GREEN', beep: 2 }
}

export async function recordTemperature(opts: {
  attendanceId?: number
  uid?: string
  celsius: number
  method: 'SENSOR' | 'MANUAL'
  context?: string
  userId?: number | null
  deviceId?: number | null
}) {
  let attId = opts.attendanceId
  if (!attId && opts.uid) {
    const child = await prisma.child.findUnique({ where: { nfc_uid: opts.uid.toUpperCase() } })
    if (!child) throw createError({ statusCode: 404, message: 'That card is not registered to a child.' })
    const att = await prisma.attendance.findUnique({ where: { child_id_date: { child_id: child.id, date: today() } } })
    if (!att) throw createError({ statusCode: 400, message: 'That child has not checked in yet today.' })
    attId = att.id
  }
  if (!attId) throw createError({ statusCode: 400, message: 'No check-in to attach this temperature to.' })
  if (!(opts.celsius >= 34 && opts.celsius <= 42))
    throw createError({ statusCode: 400, message: 'Temperature must be between 34.0 and 42.0 °C.' })

  const threshold = await feverThreshold()
  const is_fever = opts.celsius >= threshold
  const reading = await prisma.temperatureReading.create({
    data: {
      attendance_id: attId, celsius: opts.celsius, method: opts.method,
      context: opts.context || 'CHECK_IN', is_fever,
      taken_by: opts.userId ?? null, device_id: opts.deviceId ?? null,
    },
  })

  // A friendly greeting for the kiosk screen — never shown instead of a fever
  // warning, only alongside a normal reading. On their birthday it is that, and only that.
  let greeting: string | undefined
  let birthday = false
  if (!is_fever) {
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
    result: 'CHECK_IN_COMPLETE' as ScanResult, attendance_id: attId, is_fever, celsius: opts.celsius,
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
    include: { temperatures: { orderBy: { id: 'desc' } } },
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
      temperature: temp ? Number(temp.celsius) : null, is_fever: temp?.is_fever ?? false,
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
