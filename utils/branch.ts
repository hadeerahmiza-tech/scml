/** Rows carrying `centre: { id, name }`, gathered under their branch in the order they came. */
export function groupByBranch<T extends { centre?: { id: number; name: string } | null }>(rows: T[] | null | undefined) {
  const groups = new Map<number, { id: number; name: string; items: T[] }>()
  for (const r of rows || []) {
    const id = r.centre?.id ?? 0
    if (!groups.has(id)) groups.set(id, { id, name: r.centre?.name ?? '', items: [] })
    groups.get(id)!.items.push(r)
  }
  return [...groups.values()]
}
