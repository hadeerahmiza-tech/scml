import { prisma } from '../utils/prisma'

const SESSION_KEY = 'nfc_assign_session'
const WINDOW_MS = 60_000

type Session = {
  targetType: 'CHILD' | 'STAFF'
  targetId: number
  targetLabel: string
  startedBy: number
  startedAt: string  // ISO
}

/**
 * One assignment "listens" at a time, centre-wide — realistic for a single
 * front desk doing hardware setup. Stored in Settings since it is short-lived
 * operational state, not a permanent record.
 */
export async function startSession(s: Omit<Session, 'startedAt'>) {
  const value: Session = { ...s, startedAt: new Date().toISOString() }
  await prisma.setting.upsert({ where: { key: SESSION_KEY }, update: { value }, create: { key: SESSION_KEY, value } })
  return value
}

export async function endSession() {
  await prisma.setting.deleteMany({ where: { key: SESSION_KEY } })
}

export async function getSession(): Promise<Session | null> {
  const row = await prisma.setting.findUnique({ where: { key: SESSION_KEY } })
  if (!row) return null
  const s = row.value as Session
  if (Date.now() - +new Date(s.startedAt) > WINDOW_MS) { await endSession(); return null }
  return s
}

/** Who (if anyone) already holds this card — across every place a card can be assigned. */
export async function findCardOwner(uid: string) {
  const u = uid.toUpperCase()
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
 * Looks at every scan since the session began for one that named an unknown
 * card — that is the card being offered up for assignment. Works for both a
 * real device and the kiosk simulator, since both log a DeviceEvent.
 */
export async function pollCandidate(session: Session) {
  const event = await prisma.deviceEvent.findFirst({
    where: {
      result: 'UNKNOWN_CARD',
      created_at: { gte: new Date(session.startedAt) },
      uid: { not: null },
    },
    orderBy: { id: 'desc' },
  })
  return event?.uid ?? null
}
