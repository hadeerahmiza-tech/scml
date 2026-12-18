import { prisma } from '../utils/prisma'
import { notify, adminsFor, parentsForChild } from './notify'

/**
 * Late pickup ("OT"): a child collected after the branch's closing time.
 *
 * Each branch sets its own closing time and price tiers, since branches keep their own
 * hours and charge their own families. A tier is "late by at least N minutes costs RM X";
 * the highest tier reached applies, so 10 → RM10 and 15 → RM15 charge RM10 for a child
 * collected 12 minutes late, and nothing for one collected 8 minutes late.
 *
 * Nothing is billed on its own. A late check-out raises a PENDING charge and tells the
 * branch's admins; an admin charges it (the amount may be changed) or waives it. Only a
 * charge reaches the family: they are told, and it goes onto the child's next invoice.
 */

export type OvertimeTier = { minutes: number; amount: number }
export type OvertimePolicy = { enabled: boolean; closing_time: string; tiers: OvertimeTier[] }

const POLICY_KEY = 'overtime'
/** Off until a branch sets its prices: no family is charged on a guessed rate. */
const DEFAULT_POLICY: OvertimePolicy = { enabled: false, closing_time: '18:30', tiers: [] }
const MAX_TIERS = 20
const MAX_AMOUNT = 10000

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

/** Check and tidy a policy sent by an admin. Throws a message the admin can act on. */
export function normalisePolicy(raw: any): OvertimePolicy {
  const enabled = !!raw?.enabled
  const closing_time = String(raw?.closing_time ?? '').trim()
  if (!TIME_RE.test(closing_time))
    throw createError({ statusCode: 400, message: 'Enter the closing time as hours and minutes, e.g. 18:30.' })

  if (!Array.isArray(raw?.tiers)) throw createError({ statusCode: 400, message: 'Overtime prices must be a list.' })
  const seen = new Set<number>()
  const tiers: OvertimeTier[] = []
  for (const t of raw.tiers) {
    const minutes = Number(t?.minutes)
    const amount = Math.round(Number(t?.amount) * 100) / 100
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 720)
      throw createError({ statusCode: 400, message: 'Minutes late must be a whole number from 1 to 720.' })
    if (!(amount > 0) || amount > MAX_AMOUNT)
      throw createError({ statusCode: 400, message: `Each overtime price must be more than RM 0 and at most RM ${MAX_AMOUNT}.` })
    if (seen.has(minutes))
      throw createError({ statusCode: 400, message: `There are two prices for ${minutes} minutes late. Keep one.` })
    seen.add(minutes)
    tiers.push({ minutes, amount })
  }
  if (tiers.length > MAX_TIERS)
    throw createError({ statusCode: 400, message: `Keep overtime prices to ${MAX_TIERS} or fewer.` })
  if (enabled && !tiers.length)
    throw createError({ statusCode: 400, message: 'Add at least one overtime price before switching overtime on.' })

  tiers.sort((a, b) => a.minutes - b.minutes)
  return { enabled, closing_time, tiers }
}

/** A branch's overtime policy, or the default (off) if it has never been set. */
export async function overtimePolicy(centreId: number): Promise<OvertimePolicy> {
  const row = await prisma.centreSetting.findUnique({
    where: { centre_id_key: { centre_id: centreId, key: POLICY_KEY } },
  })
  if (!row) return { ...DEFAULT_POLICY }
  const v: any = row.value || {}
  return {
    enabled: !!v.enabled,
    closing_time: TIME_RE.test(String(v.closing_time)) ? String(v.closing_time) : DEFAULT_POLICY.closing_time,
    tiers: (Array.isArray(v.tiers) ? v.tiers : [])
      .map((t: any) => ({ minutes: Number(t.minutes), amount: Number(t.amount) }))
      .filter((t: OvertimeTier) => t.minutes > 0 && t.amount > 0)
      .sort((a: OvertimeTier, b: OvertimeTier) => a.minutes - b.minutes),
  }
}

export async function saveOvertimePolicy(centreId: number, policy: OvertimePolicy) {
  await prisma.centreSetting.upsert({
    where: { centre_id_key: { centre_id: centreId, key: POLICY_KEY } },
    update: { value: policy },
    create: { centre_id: centreId, key: POLICY_KEY, value: policy },
  })
}

/**
 * Whole minutes between closing time on `date` and `checkedOutAt`; 0 or less is on time.
 * `date` is a date-only column (UTC midnight of the Malaysian day) and the closing time is
 * Malaysian wall-clock time, UTC+8 all year.
 */
export function minutesLate(date: Date, closingTime: string, checkedOutAt: Date) {
  const [h, m] = closingTime.split(':').map(Number)
  const closesAt = date.getTime() + ((h * 60 + m) - 8 * 60) * 60_000
  return Math.floor((checkedOutAt.getTime() - closesAt) / 60_000)
}

/** The price for being `minutes` late: the highest tier reached, or 0 below the first. */
export function tierAmount(minutes: number, tiers: OvertimeTier[]) {
  let amount = 0
  for (const t of tiers) if (minutes >= t.minutes) amount = t.amount
  return amount
}

export const klTime = (d: Date) =>
  d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kuala_Lumpur' })
/** A date-only column as "18 Dec 2026". */
export const dayLabel = (d: Date) =>
  d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const rm = (n: number | { toString(): string }) => `RM ${Number(n).toFixed(2)}`

/** The line a charge becomes on an invoice. */
export const invoiceLabel = (c: { date: Date; minutes_late: number }) =>
  `Overtime — ${dayLabel(c.date)} (${c.minutes_late} min late)`

/**
 * Look at a day's check-out and raise, update or drop its overtime charge.
 *
 * Called after every check-out and after a check-out time is corrected. Only a charge
 * still PENDING is touched: once an admin has charged or waived it, that decision stands
 * and a later correction does not quietly undo it.
 *
 * Never throws: working out a charge must not stop a child going home.
 */
export async function assessOvertime(attendanceId: number) {
  try {
    const att = await prisma.attendance.findUnique({
      where: { id: attendanceId },
      include: { child: true, overtime: true },
    })
    if (!att?.check_out_at) return null
    const existing = att.overtime
    if (existing && existing.status !== 'PENDING') return existing

    const policy = await overtimePolicy(att.centre_id)
    if (!policy.enabled) return existing

    const minutes = minutesLate(att.date, policy.closing_time, att.check_out_at)
    const amount = tierAmount(minutes, policy.tiers)

    if (amount <= 0) {
      // On time after all (a corrected time): nothing left to decide.
      if (existing) await prisma.overtimeCharge.delete({ where: { id: existing.id } })
      return null
    }

    const data = {
      closing_time: policy.closing_time, checked_out_at: att.check_out_at,
      minutes_late: minutes, amount,
    }
    if (existing) return prisma.overtimeCharge.update({ where: { id: existing.id }, data })

    const charge = await prisma.overtimeCharge.create({
      data: { ...data, centre_id: att.centre_id, attendance_id: att.id, child_id: att.child_id, date: att.date },
    })
    await notify(await adminsFor(att.centre_id), {
      title: `Late pickup — ${att.child.full_name}`,
      body: `Picked up at ${klTime(att.check_out_at)}, ${minutes} min after closing (${policy.closing_time}). Overtime: ${rm(amount)}. Charge or waive it.`,
      link: '/admin/overtime', kind: 'OVERTIME', entity: 'OvertimeCharge', entityId: charge.id,
    })
    return charge
  } catch (e) {
    console.error('[overtime] could not assess attendance', attendanceId, e)
    return null
  }
}

/** The family hears once a price is set, or when a charge they were told about is dropped. */
export async function notifyParentsOfCharge(
  charge: { id: number; child_id: number; date: Date; minutes_late: number; amount: any },
  childName: string,
  kind: 'CHARGED' | 'WITHDRAWN',
) {
  const parents = await parentsForChild(charge.child_id)
  if (kind === 'CHARGED') {
    return notify(parents, {
      title: `Overtime charge for ${childName}`,
      body: `Picked up ${charge.minutes_late} min after closing on ${dayLabel(charge.date)}. Overtime: ${rm(charge.amount)}. It will be added to your next invoice.`,
      link: '/parent/payments', kind: 'PAYMENT', entity: 'OvertimeCharge', entityId: charge.id,
    })
  }
  return notify(parents, {
    title: `Overtime charge waived for ${childName}`,
    body: `The overtime charge of ${rm(charge.amount)} for ${dayLabel(charge.date)} has been waived.`,
    link: '/parent/payments', kind: 'PAYMENT', entity: 'OvertimeCharge', entityId: charge.id,
  })
}
