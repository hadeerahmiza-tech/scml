import { prisma } from '../utils/prisma'
import { normaliseCardUid } from '../utils/cardUid'

const SESSION_PREFIX = 'nfc_assign_session:'
const WINDOW_MS = 60_000

type Session = {
  targetType: 'CHILD' | 'STAFF'
  targetId: number
  targetLabel: string
  startedBy: number
  startedAt: string  // ISO
  /** The branches the card is for: the child's, or the staff member's. */
  centreIds: number[]
}

/**
 * Each admin listens for their own assignment, so two branches setting up cards at the
 * same time no longer overwrite each other. Stored in Settings, keyed by the admin, since
 * it is short-lived operational state, not a permanent record.
 */
const keyFor = (userId: number) => SESSION_PREFIX + userId

export async function startSession(s: Omit<Session, 'startedAt'>) {
  const value: Session = { ...s, startedAt: new Date().toISOString() }
  const key = keyFor(s.startedBy)
  await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
  return value
}

export async function endSession(userId: number) {
  await prisma.setting.deleteMany({ where: { key: keyFor(userId) } })
}

const live = (s: Session) => Date.now() - +new Date(s.startedAt) <= WINDOW_MS

export async function getSession(userId: number): Promise<Session | null> {
  const row = await prisma.setting.findUnique({ where: { key: keyFor(userId) } })
  if (!row) return null
  const s = row.value as Session
  if (!live(s)) { await endSession(userId); return null }
  return s
}

/**
 * Whether any admin is waiting for a card at one of these branches (null: the tapping
 * screen covers every branch). Used only to tell the kiosk where an unknown card went.
 */
export async function assignmentWaitingAt(centreIds: number[] | null) {
  const rows = await prisma.setting.findMany({ where: { key: { startsWith: SESSION_PREFIX } } })
  return rows.some((r) => {
    const s = r.value as Session
    return live(s) && (centreIds === null || !s.centreIds?.length || s.centreIds.some((id) => centreIds.includes(id)))
  })
}

/** Who (if anyone) already holds this card — across every place a card can be assigned. */
export async function findCardOwner(uid: string) {
  const u = normaliseCardUid(uid)
  if (!u) return null
  const child = await prisma.child.findUnique({ where: { nfc_uid: u } })
  if (child) return { type: 'Child', label: child.full_name }
  const staff = await prisma.user.findUnique({ where: { nfc_uid: u } })
  if (staff) return { type: 'Staff', label: staff.full_name }
  const guardian = await prisma.childGuardian.findUnique({ where: { nfc_uid: u } })
  if (guardian) return { type: 'Guardian', label: guardian.name }
  const pickup = await prisma.authorizedPickup.findUnique({ where: { nfc_uid: u } })
  if (pickup) return { type: 'Authorised pickup', label: pickup.name }
  return null
}

/**
 * Looks at every scan since the session began for one that named an unknown card at the
 * card's own branch — that is the card being offered up for assignment. A card tapped at
 * another branch's reader is someone else's business, and is never picked up here.
 *
 * Where the tap happened: an ESP32 belongs to a branch; a tablet logs the branches of the
 * person signed in on it. A tap with neither (the simulator with no device, or a tablet
 * signed in as a super admin) could be anywhere, and is accepted.
 */
export async function pollCandidate(session: Session) {
  const events = await prisma.deviceEvent.findMany({
    where: {
      result: 'UNKNOWN_CARD',
      created_at: { gte: new Date(session.startedAt) },
      uid: { not: null },
    },
    orderBy: { id: 'desc' },
    take: 20,
    include: { device: { select: { centre_id: true } } },
  })
  const wanted = session.centreIds || []
  const event = events.find((e) => {
    const at = e.device ? [e.device.centre_id] : (e.payload as any)?.centres
    if (!Array.isArray(at) || !wanted.length) return true
    return at.some((id: number) => wanted.includes(id))
  })
  return event?.uid ?? null
}
