<script setup>
const route = useRoute()
const { user } = useAuth()
const { t } = useLang()
const isAdmin = computed(() => user.value?.role === 'ADMIN')
const { data: badges, refresh: refreshBadges } = await useFetch('/api/badges')
if (import.meta.client) { const t = setInterval(refreshBadges, 30000); onUnmounted(() => clearInterval(t)) }
watch(() => route.path, () => refreshBadges())
const b = computed(() => badges.value || {})

const nav = computed(() => [
  { group: t('nav.daily'), items: [
    { to: isAdmin.value ? '/admin' : '/teacher', label: t('nav.dashboard'), icon: '▤', show: true },
    { to: '/kiosk', label: t('nav.kiosk'), icon: '◉', show: true, badge: b.value.needTemp },
    { to: '/staff/attendance', label: t('nav.attendance'), icon: '☑', show: true },
    { to: '/staff/care', label: t('nav.careLog'), icon: '☾', show: true },
    { to: '/staff/memos', label: t('nav.parentNotes'), icon: '✉', show: true, badge: b.value.memos },
    { to: '/staff/incidents', label: t('nav.incidents'), icon: '⚠', show: true, badge: b.value.incidents },
  ]},
  { group: t('nav.learning'), items: [
    { to: '/staff/activities', label: t('nav.activities'), icon: '✎', show: true },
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
    { to: '/admin/invoices', label: t('nav.invoices'), icon: '▤', show: isAdmin.value },
    { to: '/admin/payments', label: t('nav.payments'), icon: '▥', show: isAdmin.value, badge: b.value.payments },
    { to: '/admin/fees', label: t('nav.feePlans'), icon: '▧', show: isAdmin.value },
  ]},
  { group: t('nav.system'), items: [
    { to: '/admin/import', label: t('nav.import'), icon: '↥', show: isAdmin.value },
    { to: '/admin/export', label: t('nav.export'), icon: '↧', show: isAdmin.value },
    { to: '/admin/audit', label: t('nav.auditLog'), icon: '⎙', show: isAdmin.value },
  ]},
].map(g => ({ ...g, items: g.items.filter(i => i.show) })).filter(g => g.items.length))

const active = (to) => route.path === to || (to !== '/admin' && to !== '/teacher' && route.path.startsWith(to))
</script>

<template>
  <div data-skin="console" class="min-h-screen flex">
    <aside class="w-60 shrink-0 bg-white border-r border-sc-n200 flex flex-col">
      <div class="h-14 flex items-center px-4 border-b border-sc-n200">
        <img src="/img/logo/sicomel-logo-transparent.png" alt="Si Comel" class="h-8 w-auto" />
      </div>
      <nav class="flex-1 overflow-y-auto py-3">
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

    <div class="flex-1 min-w-0 flex flex-col">
      <header class="h-14 bg-white border-b border-sc-n200 flex items-center px-6 gap-3 shrink-0">
        <h1 class="text-base font-semibold">{{ route.meta.title || '' }}</h1>
        <div class="ml-auto flex items-center gap-2">
          <LanguageToggle />
          <NuxtLink to="/kiosk" class="sc-btn-secondary h-9">{{ t('account.openKiosk') }}</NuxtLink>
          <NotificationBell />
          <AccountMenu />
        </div>
      </header>
      <main class="flex-1 p-6 overflow-y-auto"><slot /></main>
    </div>
  </div>
</template>
