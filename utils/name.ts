/**
 * A short first name, for when there's no nickname on file. Skips common
 * Malaysian name prefixes ("Nur Aina" should read as "Aina", not "Nur") so
 * it reads naturally rather than literally taking the first word.
 * Auto-imported on both client and server (unlike server/utils/time.ts's
 * own copy, which Nitro-only code keeps using).
 */
const SKIP_PREFIXES = new Set(['nur', 'muhammad', 'mohd', 'mohammad', 'md', 'mohamed', 'nurul', 'siti'])

export function firstName(fullName: string) {
  const words = (fullName || '').trim().split(/\s+/)
  let i = 0
  while (i < words.length - 1 && SKIP_PREFIXES.has(words[i].toLowerCase())) i++
  return words[i] || fullName
}

/** The name shown prominently for a child: their nickname, or a first name if they don't have one. */
export function childTopName(child: { nickname?: string | null; full_name: string }) {
  return child.nickname || firstName(child.full_name)
}
