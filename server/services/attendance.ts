import { prisma } from '../utils/prisma'
import { today } from '../utils/time'
import { setPending, isPending } from '../utils/pendingPickup'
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
 * A card may belong to a child, a guardian, or an authorised pickup person.
 * Resolving it here means the device does not need to know the difference.
 */
export async function resolveCard(uid: string) {
  const u = uid.toUpperCase()
  const child = await prisma.child.findUnique({ where: { nfc_uid: u }, include: { classroom: true } })
  if (child) return { kind: 'CHILD' as const, child }

  // A staff member's own card — a wellness tap, not attendance or a collection.
  const staff = await prisma.user.findUnique({ where: { nfc_uid: u } })
  if (staff && staff.status === 'ACTIVE') return { kind: 'STAFF' as const, userId: staff.id }

  const guardian = await prisma.childGuardian.findUnique({ where: { nfc_uid: u }, include: { child: true } })
  if (guardian) return { kind: 'COLLECTOR' as const, name: guardian.name, childIds: [guardian.child_id] }

  const pickup = await prisma.authorizedPickup.findUnique({ where: { nfc_uid: u } })
  if (pickup && pickup.is_active) return { kind: 'COLLECTOR' as const, name: pickup.name, childIds: [pickup.child_id] }

  return { kind: 'UNKNOWN' as const }
}

/** A collector tapped: check out every child of theirs who is still in. */
export async function collectorTap(opts: { name: string; childIds: number[]; method: 'NFC' | 'SIMULATED'; deviceId?: number | null }) {
  const date = today()
  const open = await prisma.attendance.findMany({
    where: { child_id: { in: opts.childIds }, date, check_in_at: { not: null }, check_out_at: null },
    include: { child: true },
  })
  if (!open.length) {
    return { result: 'ALREADY_OUT' as ScanResult, display: `${opts.name}: nobody to collect`.slice(0, 32), led: 'YELLOW', collected: [] }
  }
  const collected: string[] = []
  for (const a of open) {
    await prisma.attendance.update({
      where: { id: a.id },
      data: {
        check_out_at: new Date(), check_out_method: opts.method,
        check_out_device: opts.deviceId ?? null, picked_up_by: opts.name,
      },
    })
    collected.push(childTopName(a.child))
    notifyPickup(a.child_id, childTopName(a.child), opts.name).catch(() => {})
  }
  return {
    result: 'CHECK_OUT' as ScanResult,
    display: `Bye ${collected.join(', ')}`.slice(0, 32), led: 'GREEN', beep: 2,
    collected, collector: opts.name,
  }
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
    // A parent or authorised adult tapping collects their child — no separate button.
    if (card.kind === 'COLLECTOR') {
      return collectorTap({
        name: card.name, childIds: card.childIds,
        method: opts.method === 'SIMULATED' ? 'SIMULATED' : 'NFC', deviceId: opts.deviceId,
      })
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

  // --- check out ---
  const out = await prisma.attendance.update({
    where: { id: att.id },
    data: {
      check_out_at: new Date(), check_out_method: opts.method,
      check_out_by: opts.userId ?? null, picked_up_by: opts.pickedUpBy ?? null,
    },
  })
  notifyPickup(child.id, childTopName(child), opts.pickedUpBy ?? null).catch(() => {})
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
  // warning, only alongside a normal reading.
  let greeting: string | undefined
  if (!is_fever) {
    const att = await prisma.attendance.findUnique({ where: { id: attId }, include: { child: true } })
    if (att) {
      const { pickGreeting } = await import('./greeting')
      greeting = await pickGreeting(childTopName(att.child), opts.celsius)
    }
  }

  return {
    result: 'CHECK_IN_COMPLETE' as ScanResult, attendance_id: attId, is_fever, celsius: opts.celsius,
    display: is_fever ? `FEVER ${opts.celsius}C` : `OK ${opts.celsius}C`,
    led: is_fever ? 'RED' : 'GREEN', reading_id: reading.id, greeting,
  }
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

/** Today's board for the kiosk and the register. */
export async function board(classroomId?: number) {
  const date = today()
  const children = await prisma.child.findMany({
    where: { deleted_at: null, status: 'ACTIVE', ...(classroomId ? { classroom_id: classroomId } : {}) },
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
