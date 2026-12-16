/**
 * Body temperatures as staff type them (the server's rules: checkCelsius in
 * server/services/attendance.ts).
 *
 * 34.0–42.0 °C is the normal range. A reading outside it can still be saved, but only
 * after a warning to check again and call the supervisor (TempRangeWarning). Below 30 or
 * above 45 is a typing slip (365 for 36.5), never a reading, and is not saved at all.
 */
export const TEMP_MIN = 34
export const TEMP_MAX = 42
export const TEMP_FLOOR = 30
export const TEMP_CEILING = 45

const num = (v: unknown) => Number(String(v ?? '').trim())
const typed = (v: unknown) => String(v ?? '').trim() !== ''

/** Whether a typed reading can be saved (perhaps after the warning). Blank is "not entered", not wrong. */
export function tempValid(v: unknown) {
  return typed(v) && num(v) >= TEMP_FLOOR && num(v) <= TEMP_CEILING
}

/** Something typed, but not a body temperature at all — show the range under the box. */
export function tempWrong(v: unknown) {
  return typed(v) && !tempValid(v)
}

/** A real reading, but outside the normal range: warn before saving it. */
export function tempOutOfRange(v: unknown) {
  return tempValid(v) && (num(v) < TEMP_MIN || num(v) > TEMP_MAX)
}
