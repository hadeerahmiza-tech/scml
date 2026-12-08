/**
 * A card's UID as the app stores it: hex, upper case, no separators ("04A1B2C3D4E5F6").
 *
 * The tablet's reader app sends that already, but a hand-typed or copied UID often
 * arrives as "04:a1:b2:c3" or "04 A1 B2 C3". Anything that is not hex after the
 * separators are taken out is not a card number, and comes back as ''.
 */
export function normaliseCardUid(raw: unknown): string {
  const uid = String(raw ?? '').replace(/[\s:\-]/g, '').toUpperCase()
  return /^[0-9A-F]{4,20}$/.test(uid) ? uid : ''
}
