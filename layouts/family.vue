<script setup>
const { user } = useAuth()
const { t } = useLang()
const route = useRoute()
const { data: badges, refresh: refreshBadges } = await useFetch('/api/badges')
// Only while the tab is in view: a phone left on this page in a pocket need not keep asking.
if (import.meta.client) { const t = setInterval(() => { if (document.visibilityState === 'visible') refreshBadges() }, 30000); onUnmounted(() => clearInterval(t)) }
watch(() => route.path, () => refreshBadges())
const b = computed(() => badges.value || {})
const tabs = computed(() => [
  { to: '/parent', label: t('nav.today'), icon: '☀' },
  { to: '/parent/photos', label: t('nav.photos'), icon: '◉' },
  { to: '/parent/notes', label: t('nav.notes'), icon: '✉' },
  { to: '/parent/incidents', label: t('nav.reports'), icon: '⚠', key: 'incidents' },
  { to: '/parent/news', label: t('nav.news'), icon: '▣', key: 'news' },
  { to: '/parent/payments', label: t('nav.fees'), icon: '▤', key: 'payments' },
])
</script>
<template>
  <div data-skin="family" class="min-h-screen flex flex-col">
    <header class="bg-white border-b border-sc-n200 sticky top-0 z-30">
      <div class="max-w-3xl mx-auto px-4 h-14 flex items-center gap-3">
        <BrandLogo class="h-8 w-auto max-w-[160px]" />
        <div class="ml-auto flex items-center gap-2">
          <LanguageToggle />
          <NotificationBell />
          <AccountMenu />
        </div>
      </div>
    </header>

    <main class="flex-1 max-w-3xl w-full mx-auto px-4 py-5 pb-24"><slot /></main>

    <nav class="fixed bottom-0 inset-x-0 bg-white border-t border-sc-n200 z-30">
      <div class="max-w-3xl mx-auto grid grid-cols-6">
        <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to"
          class="py-2.5 text-center text-[12px] relative"
          :class="route.path === t.to ? 'text-sc-orange-700 font-semibold' : 'text-sc-n500'">
          <div class="text-lg leading-none mb-0.5 relative inline-block">
            {{ t.icon }}
            <span v-if="t.key && b[t.key]"
                  class="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-sc-danger-700
                         text-white text-[10px] font-semibold grid place-items-center">
              {{ b[t.key] > 9 ? '9+' : b[t.key] }}
            </span>
          </div>{{ t.label }}
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
