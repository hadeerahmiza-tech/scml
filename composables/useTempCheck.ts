import { tempOutOfRange } from '~/utils/temperature'

type Pending = { celsius: number; resolve: (save: boolean) => void }
// One warning at a time, for the whole app; only ever set in the browser.
const pending = shallowRef<Pending | null>(null)

/**
 * Before saving a temperature: a reading outside 34.0–42.0 °C opens the warning
 * (TempRangeWarning, in app.vue) and waits for staff to choose. Resolves true to save
 * ("Save anyway", or a normal reading), false to take it again.
 */
export function useTempCheck() {
  function confirmTemp(v: unknown): Promise<boolean> {
    if (!tempOutOfRange(v)) return Promise.resolve(true)
    pending.value?.resolve(false)
    return new Promise((resolve) => { pending.value = { celsius: Number(String(v).trim()), resolve } })
  }
  function answer(save: boolean) {
    const p = pending.value
    pending.value = null
    p?.resolve(save)
  }
  return { pending, confirmTemp, answer }
}
