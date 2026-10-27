/**
 * Today's date in Malaysia as YYYY-MM-DD, for date inputs and date-only queries.
 *
 * `new Date().toISOString().slice(0, 10)` is the UTC date, which is still yesterday until
 * 8am here — every screen that defaulted a date that way showed yesterday all morning.
 */
export function malaysiaToday() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10)
}
