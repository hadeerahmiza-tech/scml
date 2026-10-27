/**
 * The branch look in force: the signed-in person's own (see server/utils/brand.ts), except
 * that a parent who has picked one of their children sees that child's branch.
 *
 * `childId` is set by the parent screens when a child is chosen and shared by key, so the
 * choice carries from one parent page to the next.
 */
export const useBrand = () => {
  const { user } = useAuth()
  const childId = useState<number | null>('sc_parent_child', () => null)
  const brand = computed(() => {
    const b = user.value?.brand
    if (!b) return null
    return (childId.value && b.children?.find((c: any) => c.child_id === childId.value)) || b
  })
  return { brand, childId }
}
