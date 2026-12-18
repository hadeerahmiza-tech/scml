<script setup>
const { t: tt, dateLocale, locale } = useLang()
const { data, refresh } = await useFetch('/api/notifications')
const open = ref(false)
async function markAll() { await $fetch('/api/notifications/read', { method: 'POST', body: {} }); refresh() }
async function go(n) {
  await $fetch('/api/notifications/read', { method: 'POST', body: { id: n.id } })
  open.value = false; refresh()
  if (n.link) navigateTo(n.link)
}
const tone = { URGENT: 'sc-chip-danger', PAYMENT: 'sc-chip-warning', OVERTIME: 'sc-chip-warning', MEMO: 'sc-chip-info', NEWS: 'sc-chip-honey', ACTIVITY: 'sc-chip-success', PROGRESS: 'sc-chip-success' }
// Only while the tab is in view.
if (import.meta.client) { const t = setInterval(() => { if (document.visibilityState === 'visible') refresh() }, 30000); onUnmounted(() => clearInterval(t)) }
</script>

<template>
  <div class="relative">
    <button class="relative w-9 h-9 rounded-md hover:bg-sc-n100 grid place-items-center" @click="open = !open" :aria-label="tt('bell.title')">
      <!-- drawn rather than an emoji, so it takes the branch colour -->
      <svg viewBox="0 0 24 24" class="w-5 h-5 text-sc-orange-700" fill="none" stroke="currentColor"
           stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      <span v-if="data?.unread" class="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-sc-danger-700 text-white text-[11px] grid place-items-center font-semibold">
        {{ data.unread > 9 ? '9+' : data.unread }}
      </span>
    </button>
    <div v-if="open" class="fixed inset-0 z-40" @click="open = false" />
    <div v-if="open" class="fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80 sc-card shadow-lg z-50 max-h-[min(26rem,calc(100vh_-_8rem))] overflow-y-auto">
      <header class="px-3 py-2 border-b border-sc-n200 flex items-center justify-between sticky top-0 bg-white">
        <span class="font-semibold text-sm">{{ tt('bell.title') }}</span>
        <button v-if="data?.unread" class="text-[12px] text-sc-orange-700" @click="markAll">{{ tt('bell.markAll') }}</button>
      </header>
      <ul class="divide-y divide-sc-n200">
        <li v-for="n in data?.rows" :key="n.id">
          <button class="w-full text-left px-3 py-2.5 hover:bg-sc-n50" :class="!n.read_at && 'bg-sc-orange-50'" @click="go(n)">
            <div class="flex items-start gap-2">
              <span :class="tone[n.kind] || 'sc-chip-neutral'" class="shrink-0">{{ n.kind.toLowerCase() }}</span>
              <div class="min-w-0">
                <div class="text-[13px] font-medium text-sc-n900">{{ serverText(n.title, locale) }}</div>
                <div class="text-[12px] text-sc-n500 line-clamp-2">{{ serverText(n.body, locale) }}</div>
                <div class="text-[11px] text-sc-n500 mt-0.5">{{ new Date(n.created_at).toLocaleString(dateLocale, { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Kuala_Lumpur' }) }}</div>
              </div>
            </div>
          </button>
        </li>
        <li v-if="!data?.rows?.length" class="px-3 py-8 text-center text-sc-n500 text-[13px]">{{ tt('bell.none') }}</li>
      </ul>
    </div>
  </div>
</template>
