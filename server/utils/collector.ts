const same = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Whether this person may take the child away — for a check-out, or a child sent home
 * with a fever. The kiosk offers the people allowed to collect, but that list is only a
 * screen; the refusal lives here. A guardian marked "not allowed to collect" is turned
 * away however the name arrives, including typed into "Other".
 *
 * `child` must include `guardians` and `pickups`. Returns whether the name is on the list.
 */
export function assertMayCollect(
  child: { nickname?: string | null; full_name: string; guardians: any[]; pickups: any[] },
  who: string,
) {
  const barred = child.guardians.find((g) => !g.can_pickup && same(g.name, who))
    ?? child.pickups.find((p) => !p.is_active && same(p.name, who))
  if (barred)
    throw createError({ statusCode: 403, message: `${barred.name} is not allowed to collect ${child.nickname || child.full_name}.` })
  return child.guardians.some((g) => g.can_pickup && same(g.name, who))
    || child.pickups.some((p) => p.is_active && same(p.name, who))
}
