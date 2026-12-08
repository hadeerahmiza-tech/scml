/** The range the server accepts for a body temperature (services/attendance.ts). */
export const TEMP_MIN = 34
export const TEMP_MAX = 42

/** Whether a typed reading is one the server will take. Blank is "not entered", not wrong. */
export function tempValid(v: unknown) {
  const n = Number(String(v ?? '').trim())
  return String(v ?? '').trim() !== '' && n >= TEMP_MIN && n <= TEMP_MAX
}

/** Something typed, but not a reading the server will take — show the range under the box. */
export function tempWrong(v: unknown) {
  return String(v ?? '').trim() !== '' && !tempValid(v)
}
