<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ layout: 'family' })
const { data: news } = await useFetch('/api/announcements')
const tone = { CELEBRATION: 'bg-sc-honey-100 border-sc-honey', IMPORTANT: 'bg-sc-orange-50 border-sc-orange', INFO: 'bg-white border-sc-n200' }
const icon = { CELEBRATION: '🎉', IMPORTANT: '❗', INFO: 'ℹ' }
</script>
<template>
  <div class="space-y-4">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">{{ t('nav.newsletter') }}</h1>
      <p class="sc-hint">{{ t('pnews.sub') }}</p>
    </div>
    <article v-for="a in news" :key="a.id" class="sc-card p-4 border" :class="tone[a.tone]" style="border-radius:12px">
      <div class="flex items-start gap-2">
        <span class="text-lg">{{ icon[a.tone] }}</span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="font-semibold text-sc-ink">{{ a.title }}</h2>
            <span v-if="a.pinned" class="sc-chip-neutral">{{ t('pnews.pinned') }}</span>
            <span v-if="a.classroom" class="sc-chip-honey">{{ a.classroom }}</span>
          </div>
          <p class="text-[14px] text-sc-n700 mt-1 whitespace-pre-line">{{ a.body }}</p>
          <!-- The picture is shown here only; the Today screen shows the text -->
          <a v-if="a.image_file_id" :href="`/api/files/${a.image_file_id}`" target="_blank" rel="noopener" class="block mt-3">
            <img :src="`/api/files/${a.image_file_id}`" :alt="a.title" loading="lazy"
                 class="w-full max-h-[420px] object-contain rounded-lg bg-sc-n50 border border-sc-n200" />
          </a>
          <div class="text-[12px] text-sc-n500 mt-2">{{ new Date(a.created_at).toLocaleDateString(dateLocale, { day:'numeric', month:'long', year:'numeric', timeZone:'Asia/Kuala_Lumpur' }) }}</div>
        </div>
      </div>
    </article>
    <p v-if="!news?.length" class="sc-card p-8 text-center text-sc-n500" style="border-radius:12px">{{ t('pnews.none') }}</p>
  </div>
</template>
