/**
 * Card taps the kiosk tablet saved while it could not reach the server.
 *
 * Kept in the tablet's own storage, so they survive the page being reloaded or the tablet
 * being signed out, and sent in the order they were made once the connection is back
 * (kiosk.vue). Each carries the time it was tapped, so arrival and going-home times are
 * the real ones, not the moment the Wi-Fi returned.
 *
 * The time is the server's clock as best the tablet knows it: `serverOffset` is set from
 * each answer the server gives, so a tablet whose own clock is wrong still saves the right
 * time.
 */
export type SavedTap = { id: string; uid: string; at: number; name: string }

const KEY = 'sc_kiosk_saved_taps'
// Far more than a morning's arrivals; past this the oldest are kept and new ones refused,
// so a stuck tablet cannot fill its storage.
const MAX = 500

let serverOffset = 0

function read(): SavedTap[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(v) ? v.filter((t) => t && typeof t.uid === 'string' && Number.isFinite(t.at)) : []
  } catch { return [] }
}

export function useTapQueue() {
  const taps = useState<SavedTap[]>('sc_saved_taps', () => [])
  if (import.meta.client && !taps.value.length) taps.value = read()

  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(taps.value)) } catch { /* storage full or blocked */ }
  }

  /** Save a tap; false when the tablet already holds as many as it will. */
  function save(uid: string, name = '') {
    taps.value = read()
    if (taps.value.length >= MAX) return false
    taps.value = [...taps.value, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, uid, at: Date.now() + serverOffset, name }]
    write()
    return true
  }

  function remove(id: string) {
    taps.value = read().filter((t) => t.id !== id)
    write()
  }

  /** Learn how far the tablet's clock is from the server's, from a response's Date header. */
  function noteServerTime(dateHeader: string | null | undefined) {
    const server = Date.parse(dateHeader || '')
    if (Number.isFinite(server)) serverOffset = server - Date.now()
  }

  return { taps, save, remove, noteServerTime }
}
