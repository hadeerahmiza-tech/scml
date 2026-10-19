/**
 * The Malaysian calendar date of a moment, as a UTC-midnight Date so date-only columns
 * compare cleanly. A backdated care log files under the day it happened, not today, which
 * is why this takes a moment rather than always reading the clock.
 */
export function malaysianDate(at: Date = new Date()) {
  const s = new Date(at.getTime() + 8 * 3600 * 1000)
  return new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()))
}

/** Today in Malaysia. */
export function today() {
  return malaysianDate()
}

/**
 * A short first name for greetings. Skips common Malaysian name prefixes
 * ("Nur Aina" should greet as "Aina", not "Nur") so the greeting reads
 * naturally rather than literally taking the first word.
 */
const SKIP_PREFIXES = new Set(['nur', 'muhammad', 'mohd', 'mohammad', 'md', 'mohamed', 'nurul', 'siti'])

export function firstName(fullName: string) {
  const words = (fullName || '').trim().split(/\s+/)
  let i = 0
  while (i < words.length - 1 && SKIP_PREFIXES.has(words[i].toLowerCase())) i++
  return words[i] || fullName
}
