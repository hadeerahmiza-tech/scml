export const useBadges = () => {
  const badges = useState<any>('sc_badges', () => ({}))
  const { data, refresh } = useFetch('/api/badges', {
    key: 'badges',
    onResponse({ response }) { if (response._data) badges.value = response._data },
  })
  return { badges, refresh }
}
