/**
 * Card taps from the reader plugged into the kiosk tablet.
 *
 * Chrome on Android will not let a web page talk to a USB smart-card reader such as the
 * ACR122U, so the tablet runs the Si Comel Kiosk app (sicomel-kiosk-android/, beside this repo):
 * a full-screen browser that reads the reader itself and hands each tap to the page.
 *
 * The app talks to the page in two ways:
 *  - events it dispatches on window:
 *      'sicomel:card'   { uid: '04A1B2C3D4E5F6' }       — a card was tapped
 *      'sicomel:reader' { connected, name, error }       — the reader was plugged in or out
 *  - `window.SicomelNative.readerStatus()`, the same status as JSON, for a page that
 *    loads after the reader was plugged in.
 *
 * In an ordinary browser none of this exists: `reader.native` stays false and nothing
 * here does anything, so the website works exactly as before.
 *
 * One screen at a time owns the taps: whoever called listenForCards() last. The kiosk
 * page listens all the time it is open; card assignment listens only while it waits for
 * a tap, so for those seconds it takes the card instead of attendance.
 */

type Handler = (uid: string) => void
export type ReaderStatus = { native: boolean; connected: boolean; name: string; error: string }
/**
 * Why a tap was not recorded, shown big on whatever screen the tablet is on
 * (CardReaderNotice): no network, the staff sign-in ran out, the server refused it, or the
 * tablet was not on Check-in.
 */
export type NotRecorded = { kind: 'offline' | 'signedOut' | 'error' | 'wrongPage'; message?: string; at: number }

declare global {
  interface Window { SicomelNative?: { readerStatus?: () => string } }
}

const handlers: Handler[] = []
let fallback: Handler | null = null
let installed = false
// The reader beeps once per tap, and the app reports a card once per time it is held
// there; this only stops a card swiped twice in a blink from counting twice.
const REPEAT_MS = 2500
let last = { uid: '', at: 0 }

function normalise(raw: unknown) {
  const uid = String(raw ?? '').replace(/[\s:\-]/g, '').toUpperCase()
  return /^[0-9A-F]{4,20}$/.test(uid) ? uid : ''
}

function deliver(raw: unknown) {
  const uid = normalise(raw)
  if (!uid) return
  const now = Date.now()
  if (uid === last.uid && now - last.at < REPEAT_MS) return
  last = { uid, at: now }
  const h = handlers[handlers.length - 1] ?? fallback
  h?.(uid)
}

export function useCardReader() {
  const reader = useState<ReaderStatus>('sc_card_reader', () => ({ native: false, connected: false, name: '', error: '' }))
  const notRecorded = useState<NotRecorded | null>('sc_not_recorded', () => null)

  if (import.meta.client && !installed) {
    installed = true
    // The server rendered the page without a reader. Changing that while the page is still
    // being taken over in the browser makes the header flicker, so the status is held
    // until the app is ready and applied then.
    let ready = false
    let pending: any = null
    const apply = (s: any) => {
      if (!ready) { pending = s; return }
      reader.value = {
        native: true,
        connected: !!s?.connected,
        name: String(s?.name || ''),
        error: String(s?.error || ''),
      }
    }
    window.addEventListener('sicomel:card', (e: Event) => deliver((e as CustomEvent).detail?.uid))
    window.addEventListener('sicomel:reader', (e: Event) => apply((e as CustomEvent).detail))
    onNuxtReady(() => {
      ready = true
      try {
        const s = window.SicomelNative?.readerStatus?.()
        if (s) pending = JSON.parse(s)
      } catch { /* an older app without the status call: events still arrive */ }
      if (pending || window.SicomelNative) apply(pending || { connected: false })
    })
  }

  /** Take every tap until the returned function is called. */
  function listenForCards(handler: Handler) {
    handlers.push(handler)
    return () => {
      const i = handlers.lastIndexOf(handler)
      if (i >= 0) handlers.splice(i, 1)
    }
  }

  /** What happens to a tap when no screen is listening (the app-wide notice). */
  function setFallback(handler: Handler | null) { fallback = handler }

  /** Tell whoever is at the door, in large letters, that this tap did not count. */
  function warnNotRecorded(kind: NotRecorded['kind'], message?: string) {
    notRecorded.value = { kind, message, at: Date.now() }
  }

  /**
   * Sort a failed request into why it failed. A request that never got an answer has no
   * status code: the network is down.
   */
  function failureKind(e: any): NotRecorded['kind'] {
    const code = e?.statusCode ?? e?.response?.status
    if (!code) return 'offline'
    if (code === 401) return 'signedOut'
    return 'error'
  }

  return { reader, listenForCards, setFallback, notRecorded, warnNotRecorded, failureKind }
}
