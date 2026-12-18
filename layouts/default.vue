<script setup>
const route = useRoute()
const { user } = useAuth()
const { t } = useLang()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
// Branches are opened, renamed and closed by whoever answers for the whole group.
const isSuperAdmin = computed(() => user.value?.role === 'SUPER_ADMIN')
const { data: badges, refresh: refreshBadges } = await useFetch('/api/badges')
// Only while the tab is in view: a phone left on this page in a pocket need not keep asking.
if (import.meta.client) { const t = setInterval(() => { if (document.visibilityState === 'visible') refreshBadges() }, 30000); onUnmounted(() => clearInterval(t)) }
watch(() => route.path, () => refreshBadges())
const b = computed(() => badges.value || {})

// Off-canvas on phones, always-on from lg up. Closes on navigation so a tap
// on a nav item does not leave the panel covering the page it just opened.
const sidebarOpen = ref(false)
watch(() => route.fullPath, () => { sidebarOpen.value = false })
const totalBadges = computed(() =>
  Object.values(b.value).reduce((n, v) => n + (Number(v) || 0), 0))

const nav = computed(() => [
  { group: t('nav.daily'), items: [
    { to: isAdmin.value ? '/admin' : '/teacher', label: t('nav.dashboard'), icon: '▤', show: true },
    { to: '/kiosk', label: t('nav.kiosk'), icon: '◉', show: true, badge: b.value.needTemp },
    { to: '/staff/attendance', label: t('nav.attendance'), icon: '☑', show: true },
    { to: '/staff/care', label: t('nav.careLog'), icon: '☾', show: true },
    { to: '/staff/memos', label: t('nav.parentNotes'), icon: '✉', show: true, badge: b.value.memos },
    { to: '/staff/incidents', label: t('nav.incidents'), icon: '⚠', show: true, badge: b.value.incidents },
    { to: '/admin/daily-menu', label: t('nav.dailyMenu'), icon: '🍽', show: isAdmin.value },
  ]},
  { group: t('nav.learning'), items: [
    { to: '/staff/activities', label: t('nav.activities'), icon: '✎', show: true },
    { to: '/staff/rpa', label: t('rpa.short'), icon: '▤', show: true },
    { to: '/staff/progress', label: t('nav.progress'), icon: '↗', show: true },
    { to: '/admin/announcements', label: t('nav.newsletter'), icon: '▣', show: true, badge: b.value.announcements },
  ]},
  { group: t('nav.children'), items: [
    { to: '/admin/children', label: t('nav.childrenList'), icon: '◇', show: true },
    { to: '/admin/approvals', label: t('nav.registrations'), icon: '⊕', show: isAdmin.value, badge: b.value.approvals },
    { to: '/admin/classes', label: t('nav.classrooms'), icon: '▦', show: isAdmin.value },
    { to: '/admin/users', label: t('nav.people'), icon: '◎', show: isAdmin.value },
  ]},
  { group: t('nav.finance'), items: [
    { to: '/admin/invoices', label: t('nav.invoices'), icon: '▢', show: isAdmin.value },
    { to: '/admin/payments', label: t('nav.payments'), icon: '▥', show: isAdmin.value, badge: b.value.payments },
    { to: '/admin/fees', label: t('nav.feePlans'), icon: '▧', show: isAdmin.value },
    { to: '/admin/overtime', label: t('nav.overtime'), icon: '◷', show: isAdmin.value, badge: b.value.overtime },
  ]},
  { group: t('nav.system'), items: [
    { to: '/admin/import', label: t('nav.import'), icon: '↥', show: isAdmin.value },
    { to: '/admin/export', label: t('nav.export'), icon: '↧', show: isAdmin.value },
    { to: '/admin/audit', label: t('nav.auditLog'), icon: '⎙', show: isAdmin.value },
    { to: '/admin/devices', label: t('nav.devices'), icon: '◫', show: isAdmin.value },
    { to: '/admin/greetings', label: t('nav.greetings'), icon: '☺', show: isAdmin.value },
    { to: '/admin/centres', label: t('nav.branches'), icon: '⌂', show: isSuperAdmin.value },
    { to: '/admin/settings', label: t('nav.settings'), icon: '⚙', show: isAdmin.value },
  ]},
].map(g => ({ ...g, items: g.items.filter(i => i.show) })).filter(g => g.items.length))

const active = (to) => route.path === to || (to !== '/admin' && to !== '/teacher' && route.path.startsWith(to))
</script>

<template>
  <div data-skin="console" class="min-h-screen lg:h-screen lg:overflow-hidden flex">
    <!--
      From lg up the sidebar and the page scroll independently: the shell is pinned to
      the viewport and only the two inner panes scroll, so reading a long page never
      carries the nav away with it. Below lg the sidebar is an off-canvas drawer with
      nothing to scroll alongside, so the page scrolls normally — pinning it there
      would only hide the bottom of the page behind a phone's browser bar.
    -->
    <!-- dim the page behind the drawer, and let a tap outside close it -->
    <div v-if="sidebarOpen" class="fixed inset-0 bg-black/40 z-40 lg:hidden" @click="sidebarOpen = false" />

    <aside
      class="w-60 shrink-0 bg-white border-r border-sc-n200 flex flex-col
             fixed inset-y-0 left-0 z-50 transition-transform duration-200
             lg:static lg:translate-x-0 lg:transition-none"
      :class="sidebarOpen ? 'translate-x-0' : '-translate-x-full'">
      <div class="h-14 flex items-center px-4 border-b border-sc-n200 gap-2">
        <BrandLogo class="h-8 w-auto max-w-[160px]" />
        <button class="ml-auto w-9 h-9 rounded-md hover:bg-sc-n100 grid place-items-center lg:hidden"
                :aria-label="t('layout.closeMenu')" @click="sidebarOpen = false">✕</button>
      </div>
      <!-- min-h-0: without it a flex item refuses to shrink below its content, so the
           overflow never engages and the nav pushes the sidebar taller instead. -->
      <nav class="flex-1 min-h-0 overflow-y-auto py-3">
        <div v-for="g in nav" :key="g.group" class="mb-4">
          <div class="px-4 mb-1 text-[11px] font-semibold text-sc-n500 uppercase tracking-wider">{{ g.group }}</div>
          <NuxtLink v-for="i in g.items" :key="i.to" :to="i.to"
            class="flex items-center gap-3 px-4 py-2 text-sm text-sc-n700 hover:bg-sc-n50 border-l-2"
            :class="active(i.to) ? 'border-sc-orange bg-sc-orange-50 text-sc-orange-700 font-medium' : 'border-transparent'">
            <span class="w-4 text-center opacity-70">{{ i.icon }}</span>
            <span class="flex-1">{{ i.label }}</span>
            <span v-if="i.badge" class="min-w-[18px] h-[18px] px-1 rounded-full bg-sc-danger-700 text-white
                   text-[11px] font-semibold grid place-items-center shrink-0"
                  :title="`${i.badge} need attention`">{{ i.badge > 9 ? '9+' : i.badge }}</span>
          </NuxtLink>
        </div>
      </nav>
      <div class="p-3 border-t border-sc-n200">
        <NuxtLink to="/profile" class="block text-sm font-medium text-sc-n900 truncate hover:text-sc-orange-700">
          {{ user?.full_name }}
        </NuxtLink>
        <div class="text-[12px] text-sc-n500">{{ user?.role }}</div>
      </div>
    </aside>

    <div class="flex-1 min-w-0 lg:min-h-0 flex flex-col">
      <header class="h-14 bg-white border-b border-sc-n200 flex items-center px-4 sm:px-6 gap-2 sm:gap-3 shrink-0">
        <button class="relative w-9 h-9 -ml-1 rounded-md hover:bg-sc-n100 grid place-items-center lg:hidden"
                :aria-label="t('layout.openMenu')" :aria-expanded="sidebarOpen" @click="sidebarOpen = true">
          <span class="text-lg leading-none">☰</span>
          <span v-if="totalBadges" class="absolute top-1 right-1 w-2 h-2 rounded-full bg-sc-danger-700" />
        </button>
        <h1 class="text-base font-semibold truncate">{{ route.meta.title ? t(route.meta.title) : '' }}</h1>
        <div class="ml-auto flex items-center gap-1.5 sm:gap-2">
          <LanguageToggle />
          <NuxtLink to="/kiosk" class="sc-btn-secondary h-9 hidden md:inline-flex">{{ t('account.openKiosk') }}</NuxtLink>
          <NotificationBell />
          <AccountMenu />
        </div>
      </header>
      <main class="flex-1 lg:min-h-0 p-4 sm:p-6 overflow-y-auto"><slot /></main>
    </div>
  </div>
</template>
