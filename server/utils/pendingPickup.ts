/**
 * In-memory flag for a child whose own NFC card was tapped to leave but who has not
 * been checked out yet — the kiosk screen must show who is collecting them first.
 * A guardian or authorised pickup person tapping their OWN card skips this entirely
 * (handled by collectorTap, which already knows who is collecting).
 *
 * Entries expire after 5 minutes so a forgotten tap does not block checkout forever.
 */
const EXPIRY_MS = 5 * 60 * 1000

const store = new Map<number, number>() // child_id -> tapped-at timestamp

export function setPending(childId: number) {
  store.set(childId, Date.now())
}

export function isPending(childId: number) {
  sweep()
  return store.has(childId)
}

export function clearPending(childId: number) {
  store.delete(childId)
}

export function listPending(): number[] {
  sweep()
  return [...store.keys()]
}

function sweep() {
  const cutoff = Date.now() - EXPIRY_MS
  for (const [id, at] of store) {
    if (at < cutoff) store.delete(id)
  }
}
