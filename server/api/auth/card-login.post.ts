import { prisma } from '~~/server/utils/prisma'
import { signToken } from '~~/server/utils/auth'
import { record } from '~~/server/utils/audit'
import { brandFor } from '~~/server/utils/brand'
import { normaliseCardUid } from '~~/server/utils/cardUid'
import { readTablet } from '~~/server/utils/kioskTablet'

const STAFF = ['SUPER_ADMIN', 'ADMIN', 'TEACHER']

/**
 * A staff card tapped on the sign-in page of an approved tablet opens Check-in under that
 * person's name: everything recorded there is theirs. The session is a kiosk one: it opens
 * Check-in and nothing else, and leaving Check-in signs it out.
 */
export default defineEventHandler(async (event) => {
  const tablet = await readTablet(event)
  if (!tablet)
    throw createError({ statusCode: 403, message: 'Card sign-in is not turned on for this tablet. Sign in with your email and password.' })

  const uid = normaliseCardUid((await readBody(event).catch(() => null))?.uid)
  if (!uid) throw createError({ statusCode: 400, message: 'No card UID given.' })

  // Someone trying card numbers one after another: stop for a while.
  const fails = await prisma.auditLog.count({
    where: { action: 'CARD_LOGIN_FAILED', created_at: { gte: new Date(Date.now() - 15 * 60 * 1000) } },
  })
  if (fails >= 20)
    throw createError({ statusCode: 429, message: 'Too many attempts. Wait 15 minutes, then try again.' })

  const user = await prisma.user.findUnique({ where: { nfc_uid: uid }, include: { centres: true } })
  const staff = !!user && !user.deleted_at && user.status === 'ACTIVE' && STAFF.includes(user.role)
  const here = staff && (user!.role === 'SUPER_ADMIN' || tablet.centres == null
    || user!.centres.some((c) => tablet.centres!.includes(c.centre_id)))
  if (!here) {
    await record(event, {
      action: 'CARD_LOGIN_FAILED', severity: 'WARNING', entity: 'User', entityId: user?.id, entityLabel: uid,
      actorOverride: { name: user?.full_name || 'unknown card', role: 'ANONYMOUS' },
    })
    throw createError({ statusCode: 401, message: 'This card cannot open Check-in on this tablet.' })
  }

  const actor = { id: user!.id, role: user!.role, full_name: user!.full_name, email: user!.email, kiosk: true }
  setCookie(event, 'sc_token', signToken(actor), {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 12,
    secure: process.env.NODE_ENV === 'production',
  })
  if (user!.language) setCookie(event, 'sc_lang', user!.language, { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', path: '/' })
  await record(event, {
    action: 'CARD_LOGIN', severity: 'INFO', entity: 'User', entityId: user!.id, entityLabel: user!.full_name,
    actorOverride: { name: user!.full_name, role: user!.role },
  })
  return { user: { ...actor, must_change_pw: false, language: user!.language, has_children: false, brand: await brandFor(actor) } }
})
