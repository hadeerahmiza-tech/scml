import { childTopName } from '../../utils/name'

/**
 * An incident is read by every family whose child was involved. A child whose family has
 * not agreed to be named appears to the others as "another child" — so no text another
 * family reads may name them in any form staff might write.
 *
 * "Any form" is the full name, the nickname, the short name the app greets them by, and
 * each distinctive word of the full name: "Adam bit Chloe" must be caught for Adam bin
 * Hafiz with no nickname on file. Words every second name contains (bin, binti, Muhammad,
 * Nur…) say nothing about who is meant and are left out, or no incident could be written.
 */
const COMMON = new Set([
  'bin', 'binti', 'bt', 'bte', 'bn', 'al', 'ap', 'anak', 'ak', 'a/l', 'a/p', 'b',
  'muhammad', 'mohammad', 'mohamad', 'mohamed', 'mohd', 'muhd', 'md', 'nur', 'nurul', 'siti',
  'abdul', 'abd', 'ahmad', 'syed', 'sharifah', 'wan', 'nik', 'tengku', 'che', 'abu', 'ibni', 'ibnu',
  'the', 'and', 'child', 'another',
])

type Child = { id: number; full_name: string; nickname: string | null }
type Party = { childId: number; revealToOthers?: boolean; injury?: string | null }

function namesOf(c: Child) {
  const forms = [c.full_name, c.nickname, childTopName(c)]
    .filter(Boolean).map((n) => String(n).trim().toLowerCase())
  const words = c.full_name.toLowerCase().split(/[\s,.'’()-]+/).filter((w) => w.length >= 3 && !COMMON.has(w))
  return [...new Set([...forms, ...words])].filter((n) => n.length >= 2)
}

/** Whole-word, any case: "Ali" names Ali but not "quality". */
const mentions = (text: string, name: string) =>
  new RegExp(`(^|[^\\p{L}])${name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}($|[^\\p{L}])`, 'iu').test(text)

/**
 * Refuse the incident if any text a family reads names a child hidden from that family.
 * The shared fields (description, action taken, location) are read by every family; a
 * child's injury note is read by their own family, so it must not name the others.
 */
export function assertNoHiddenNames(
  parties: Party[], children: Child[],
  shared: { description?: string | null; action_taken?: string | null; location?: string | null },
) {
  const byId = new Map(children.map((c) => [c.id, c]))
  const hidden = parties.filter((p) => !p.revealToOthers).map((p) => byId.get(Number(p.childId))).filter(Boolean) as Child[]
  if (!hidden.length) return

  const leak = (text: string, among: Child[]) => among.find((c) => namesOf(c).some((n) => mentions(text, n)))
  const label = (c: Child) => c.nickname || c.full_name

  const sharedText = [shared.description, shared.action_taken, shared.location].filter(Boolean).join('\n')
  const inShared = leak(sharedText, hidden)
  if (inShared)
    throw createError({
      statusCode: 400,
      message: `The description, action taken or location names ${label(inShared)}, but that child is not revealed to the other families. Write "the other child" instead, or turn on "reveal name" for them.`,
    })

  for (const p of parties) {
    if (!p.injury) continue
    const others = hidden.filter((c) => c.id !== Number(p.childId))
    const inInjury = leak(p.injury, others)
    if (inInjury) {
      const who = byId.get(Number(p.childId))
      throw createError({
        statusCode: 400,
        message: `The injury note for ${who ? label(who) : 'a child'} names ${label(inInjury)}, who is not revealed to that family. Write "the other child" instead.`,
      })
    }
  }
}
