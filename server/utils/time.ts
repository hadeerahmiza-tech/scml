/** The Malaysian calendar date, stored as a UTC-midnight Date so date-only columns compare cleanly. */
export function today() {
  const now = new Date(Date.now() + 8 * 3600 * 1000)
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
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
