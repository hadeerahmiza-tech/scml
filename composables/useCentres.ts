/**
 * The branches the signed-in person covers, shared by one cache key so the pickers on
 * half a dozen screens do not each fetch their own copy.
 *
 * A super admin gets every branch, including closed ones; an admin gets only theirs.
 * A teacher has no business asking — the endpoint is admin-only — so for them the list
 * stays empty and every picker simply never appears.
 *
 * `multi` is the question each form actually has: for a single-branch admin the picker is
 * noise, because the server fills the branch in for them.
 */
export const useCentres = async () => {
  const { user } = useAuth()
  const mayAsk = user.value?.role === 'ADMIN' || user.value?.role === 'SUPER_ADMIN'

  const { data, refresh } = await useFetch<any[]>('/api/admin/centres', {
    key: 'admin-centres',
    immediate: mayAsk,
    default: () => [],
  })

  const centres = computed(() => data.value || [])
  const multi = computed(() => centres.value.length > 1)
  /** What a form should start with: the only branch, or nothing to force a choice. */
  const soleCentreId = computed(() => (centres.value.length === 1 ? centres.value[0].id : ''))

  return { centres, multi, soleCentreId, refresh }
}
