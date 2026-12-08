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
  { to: '/parent/activities', label: t('nav.activities'), icon: '◉' },
  { to: '/parent/notes', label: t('nav.notes'), icon: '✉' },
  { to: '/parent/incidents', label: t('nav.reports'), icon: '⚠', key: 'incidents' },
  { to: '/parent/news', label: t('nav.news'), icon: '▣', key: 'news' },
  { to: '/parent/payments', label: t('nav.fees'), icon: '▤', key: 'payments' },
])
</script>
<template>
  <div data-skin="family" class="min-h-screen flex flex-col overflow-x-clip">
    <header class="bg-white border-b border-sc-n200 sticky top-0 z-30">
      <div class="max-w-3xl mx-auto px-3 sm:px-4 h-14 flex items-center gap-2 sm:gap-3">
        <!-- the logo gives way first, so the buttons on the right never get pushed off a small phone -->
        <BrandLogo class="h-8 w-auto min-w-0 shrink max-w-[110px] min-[400px]:max-w-[140px] sm:max-w-[160px]" />
        <div class="ml-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LanguageToggle />
          <NotificationBell />
          <AccountMenu />
        </div>
      </div>
    </header>

    <main class="flex-1 max-w-3xl w-full min-w-0 mx-auto px-3 sm:px-4 py-5 pb-24"><slot /></main>

    <nav class="fixed bottom-0 inset-x-0 bg-white border-t border-sc-n200 z-30">
      <div class="max-w-3xl mx-auto grid grid-cols-6">
        <NuxtLink v-for="t in tabs" :key="t.to" :to="t.to"
          class="py-2.5 px-px text-center text-[11px] min-[400px]:text-[12px] relative min-w-0"
          :class="route.path === t.to ? 'text-sc-orange-700 font-semibold' : 'text-sc-n500'">
          <div class="leading-none mb-0.5">
            <span class="text-lg relative inline-block">
              {{ t.icon }}
              <span v-if="t.key && b[t.key]"
                    class="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-sc-danger-700
                           text-white text-[10px] font-semibold grid place-items-center">
                {{ b[t.key] > 9 ? '9+' : b[t.key] }}
              </span>
            </span>
          </div>
          <!-- a label too long for its column on a small phone shortens rather than spills -->
          <div class="truncate">{{ t.label }}</div>
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
