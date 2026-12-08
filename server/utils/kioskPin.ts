import bcrypt from 'bcryptjs'
import { prisma } from './prisma'

/**
 * The PIN that lets staff leave the check-in screen on the kiosk tablet.
 *
 * The tablet stays signed in to a staff account all day at the front door, so without a
 * PIN a parent or child could tap "Exit kiosk" and walk into the staff app. One PIN for
 * the whole group, set by a super admin, kept only as a hash.
 */
const PIN_KEY = 'kiosk_exit_pin'
const FAIL_KEY = 'kiosk_pin_failures'
const MAX_TRIES = 5
const LOCK_MS = 5 * 60 * 1000

export async function kioskPinHash(): Promise<string | null> {
  const row = await prisma.setting.findUnique({ where: { key: PIN_KEY } })
  const v = row?.value as any
  return typeof v === 'string' && v ? v : null
}

export async function setKioskPin(pin: string | null) {
  if (!pin) {
    await prisma.setting.deleteMany({ where: { key: PIN_KEY } })
    return
  }
  const value = await bcrypt.hash(pin, 10)
  await prisma.setting.upsert({ where: { key: PIN_KEY }, update: { value }, create: { key: PIN_KEY, value } })
}

/** true: right PIN (or none set). Throws 429 while locked out after too many wrong ones. */
export async function checkKioskPin(pin: string): Promise<{ ok: boolean; lockedNow: boolean }> {
  const hash = await kioskPinHash()
  if (!hash) return { ok: true, lockedNow: false }

  const row = await prisma.setting.findUnique({ where: { key: FAIL_KEY } })
  const f = (row?.value as any) || { count: 0, until: 0 }
  if (f.until && Date.now() < f.until)
    throw createError({ statusCode: 429, message: 'Too many wrong PINs. Try again in a few minutes.' })

  if (await bcrypt.compare(String(pin || ''), hash)) {
    if (row) await prisma.setting.delete({ where: { key: FAIL_KEY } })
    return { ok: true, lockedNow: false }
  }
  const count = (f.until ? 0 : f.count || 0) + 1
  const value = count >= MAX_TRIES ? { count: 0, until: Date.now() + LOCK_MS } : { count, until: 0 }
  await prisma.setting.upsert({ where: { key: FAIL_KEY }, update: { value }, create: { key: FAIL_KEY, value } })
  return { ok: false, lockedNow: count >= MAX_TRIES }
}
