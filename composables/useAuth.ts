export const useAuth = () => {
  const user = useState<any>('sc_user', () => null)

  async function fetchMe() {
    try {
      // During SSR $fetch does not carry the browser's cookies, so forward them.
      const headers = import.meta.server ? useRequestHeaders(['cookie']) : undefined
      user.value = await $fetch('/api/auth/me', { headers })
    } catch {
      user.value = null
    }
    return user.value
  }
  async function login(email: string, password: string, next?: unknown) {
    const res: any = await $fetch('/api/auth/login', { method: 'POST', body: { email, password } })
    user.value = res.user
    // The route middleware still decides whether this person may open it.
    await navigateTo(safeNext(next) || homeFor(res.user))
  }
  async function logout() {
    await $fetch('/api/auth/logout', { method: 'POST' })
    user.value = null
    await navigateTo('/login')
  }
  return { user, fetchMe, login, logout }
}
