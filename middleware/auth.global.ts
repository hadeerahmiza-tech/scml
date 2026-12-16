export default defineNuxtRouteMiddleware(async (to) => {
  const open = ['/login']
  const { user, fetchMe } = useAuth()
  if (!user.value) await fetchMe()
  // Remember where they were going, so the kiosk tablet comes back to Check-in.
  if (!user.value && !open.includes(to.path))
    return navigateTo(to.path === '/' ? '/login' : { path: '/login', query: { next: to.fullPath } })
  if (!user.value) return

  // A card sign-in (a staff card tapped on the kiosk tablet) opens Check-in and nothing
  // else; leaving Check-in signs it out. The server refuses everything else anyway.
  if (user.value.kiosk) return to.path === '/kiosk' ? undefined : navigateTo('/kiosk')

  // Nobody gets past a starting password.
  if (user.value.must_change_pw && to.path !== '/change-password') return navigateTo('/change-password')
  if (!user.value.must_change_pw && to.path === '/change-password') { /* allow voluntary change */ }

  const role = user.value.role
  const home = homeFor(user.value)
  if (to.path === '/login' || to.path === '/') return navigateTo(home)
  if (to.path === '/change-password') return

  // Pages every signed-in person may open, whatever their role.
  const shared = ['/profile', '/change-password']
  if (shared.includes(to.path)) return

  // A parent never reaches staff screens. The parent area, though, is open to anyone who
  // is a guardian of a child here — a teacher with their own child at the centre included.
  // It shows them only their own children, as it does for any parent.
  if (role === 'PARENT' && !to.path.startsWith('/parent')) return navigateTo('/parent')
  if (role !== 'PARENT' && to.path.startsWith('/parent') && !user.value.has_children)
    return navigateTo(home)
  // A teacher keeps the few /admin screens the nav offers them — children and
  // newsletters — but not the admin dashboard itself, which is centre-wide.
  if (role === 'TEACHER' && (to.path === '/admin'
      || /^\/admin\/(users|classes|import|export|audit|invoices|payments|fees|approvals|devices|greetings|settings|centres)/.test(to.path)))
    return navigateTo('/teacher')
})
