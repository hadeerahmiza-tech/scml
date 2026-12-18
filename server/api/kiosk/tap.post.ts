import { requireStaff } from '~~/server/utils/auth'
import { handleScan } from '~~/server/services/attendance'
import { assignmentWaitingAt } from '~~/server/services/nfcAssign'
import { resolveScope } from '~~/server/utils/centre'
import { normaliseCardUid } from '~~/server/utils/cardUid'
import { prisma } from '~~/server/utils/prisma'
import { today, malaysianDate } from '~~/server/utils/time'

/**
 * Path A on a tablet — a card tapped on the reader plugged into the kiosk tablet.
 *
 * The ESP32 posts to /api/device/scan with its own key. The tablet is different: the
 * reader sits beside a screen a member of staff is already signed in to, so the tap
 * travels with that session. It goes through the same handleScan as every other path,
 * scoped to the branches the signed-in person works at, so a card from another branch
 * reads as unknown here.
 *
 * An unknown card is logged as UNKNOWN_CARD like any other reader's tap, which is what
 * lets an admin assigning a card from a laptop pick it up (nfcAssign.pollCandidate).
 */
export default defineEventHandler(async (event) => {
  const actor = requireStaff(event)
  const body = await readBody(event).catch(() => null)
  const uid = normaliseCardUid(body?.uid)
  if (!uid) throw createError({ statusCode: 400, message: 'No card UID given.' })

  // A tap the tablet saved while the internet was down, sent now with the time it was
  // made. Only today's: yesterday's register is closed, and a tap that old is better
  // recorded by hand than guessed at. A time a little ahead (a tablet clock running fast)
  // is taken as now.
  let at: Date | undefined
  if (body?.at != null) {
    const ms = Number(body.at)
    if (!Number.isFinite(ms)) throw createError({ statusCode: 400, message: 'The saved tap time could not be read.' })
    at = new Date(Math.min(ms, Date.now()))
    if (+malaysianDate(at) !== +today())
      throw createError({ statusCode: 400, message: 'This tap was saved on an earlier day, so it was not recorded. Record it by hand if needed.' })
  }

  const res: any = await handleScan({ uid, method: 'NFC', userId: actor.id, at, queued: !!at })
  // A staff card whose account has gone comes back empty from the wellness service.
  const out = res ?? { result: 'UNKNOWN_CARD', display: 'Card not registered', led: 'RED' }

  // Where the tap happened, as far as anyone can tell: the branches of whoever is signed
  // in (null for a super admin, who covers them all). Card assignment matches on it.
  const scope = await resolveScope(event)
  const centres = scope.kind === 'all' ? null : scope.ids
  await prisma.deviceEvent.create({
    data: {
      device_id: null, kind: 'TABLET', uid, result: out.result,
      payload: { by: actor.id, centres, ...(at ? { queued: true, tapped_at: at.toISOString() } : {}) },
    },
  })

  // Tell the tablet when an unknown card has just gone to an assignment waiting at this
  // branch, so it can say so rather than "not registered". No name: the screen faces
  // the door.
  if (out.result === 'UNKNOWN_CARD' && await assignmentWaitingAt(centres))
    return { ...out, uid, assigning: true }
  return { ...out, uid }
})
