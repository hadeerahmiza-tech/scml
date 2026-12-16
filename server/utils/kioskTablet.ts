import type { H3Event } from 'h3'
import { prisma } from './prisma'
import { signTablet, verifyTablet } from './auth'

/**
 * Tablets where staff may open Check-in by tapping their own card, without a password.
 *
 * A card number is not a secret: it is printed by any phone that reads the card. So a
 * card alone must never sign anyone in. It works only on a tablet an admin has approved
 * while signed in on it with their password, which leaves a long-lived cookie on that
 * tablet. The cookie names the branches the admin covered (null: every branch, from a
 * super admin), and only staff of those branches can sign in with a card there.
 *
 * A super admin can withdraw every approval at once (Settings): each cookie carries the
 * epoch it was made in, and raising the epoch makes all of them stale.
 */
const COOKIE = 'sc_tablet'
const EPOCH_KEY = 'kiosk_tablet_epoch'
const MAX_AGE = 60 * 60 * 24 * 400   // the most a browser keeps a cookie

export type Tablet = { centres: number[] | null; by: number; epoch: number }

async function epoch(): Promise<number> {
  const row = await prisma.setting.findUnique({ where: { key: EPOCH_KEY } })
  return Number(row?.value) || 0
}

/** The approval this tablet carries, if it is still good. */
export async function readTablet(event: H3Event): Promise<Tablet | null> {
  const token = getCookie(event, COOKIE)
  if (!token) return null
  const p = verifyTablet(token)
  if (!p || Number(p.epoch) !== await epoch()) return null
  return { centres: Array.isArray(p.centres) ? p.centres.map(Number) : null, by: Number(p.by), epoch: Number(p.epoch) }
}

export async function approveTablet(event: H3Event, t: { centres: number[] | null; by: number }) {
  setCookie(event, COOKIE, signTablet({ ...t, epoch: await epoch() }), {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: MAX_AGE,
    secure: process.env.NODE_ENV === 'production',
  })
}

export function forgetTablet(event: H3Event) {
  deleteCookie(event, COOKIE, { path: '/' })
}

/** Withdraw every tablet's approval. */
export async function resetTablets() {
  const value = (await epoch()) + 1
  await prisma.setting.upsert({ where: { key: EPOCH_KEY }, update: { value }, create: { key: EPOCH_KEY, value } })
}
