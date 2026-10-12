export default defineNuxtRouteMiddleware(async (to) => {
  const open = ['/login']
  const { user, fetchMe } = useAuth()
  if (!user.value) await fetchMe()
  if (!user.value && !open.includes(to.path)) return navigateTo('/login')
  if (!user.value) return

  // Nobody gets past a starting password.
  if (user.value.must_change_pw && to.path !== '/change-password') return navigateTo('/change-password')
  if (!user.value.must_change_pw && to.path === '/change-password') { /* allow voluntary change */ }

  const role = user.value.role
  const home = role === 'PARENT' ? '/parent' : role === 'TEACHER' ? '/teacher' : '/admin'
  if (to.path === '/login' || to.path === '/') return navigateTo(home)
  if (to.path === '/change-password') return

  // Pages every signed-in person may open, whatever their role.
  const shared = ['/profile', '/change-password']
  if (shared.includes(to.path)) return

  // Parents never reach staff screens, and staff never reach the parent app.
  if (role === 'PARENT' && !to.path.startsWith('/parent')) return navigateTo('/parent')
  if (role !== 'PARENT' && to.path.startsWith('/parent')) return navigateTo(home)
  // A teacher keeps the few /admin screens the nav offers them — children and
  // newsletters — but not the admin dashboard itself, which is centre-wide.
  if (role === 'TEACHER' && (to.path === '/admin'
      || /^\/admin\/(users|classes|import|export|audit|invoices|payments|fees|approvals|devices|greetings|settings)/.test(to.path)))
    return navigateTo('/teacher')
})
