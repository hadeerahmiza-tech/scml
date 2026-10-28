<script setup>
/** One activity as a parent sees it: what happened, the teacher's note about their child, and the photos they are in. */
const props = defineProps({ a: { type: Object, required: true }, name: { type: String, default: '' } })
const emit = defineEmits(['open'])
const { t, dateLocale, locale } = useLang()
// PERMATA areas carry both names; the chosen language leads.
const areaName = (en, bm) => (locale.value === 'ms' ? bm || en : en)
const day = (d) => new Date(d).toLocaleDateString(dateLocale.value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' })
</script>

<template>
  <article class="sc-card p-4 space-y-2" style="border-radius:12px">
    <div class="text-[12px] text-sc-n500 tnum">
      {{ day(a.date) }}<span v-if="a.start_time"> · {{ a.start_time }}<span v-if="a.end_time">–{{ a.end_time }}</span></span><span v-if="a.classroom"> · {{ a.classroom }}</span>
    </div>
    <div class="flex items-center gap-2 flex-wrap">
      <h3 class="font-semibold text-sc-n900">{{ a.title }}</h3>
      <span v-if="a.scope === 'INDIVIDUAL'" class="sc-chip-info">{{ t('ph.justChild', { name }) }}</span>
    </div>
    <p v-if="a.description" class="text-[14px] text-sc-n700">{{ a.description }}</p>
    <p v-if="a.note" class="text-[13px] text-sc-warning-700 bg-sc-honey-100 rounded-md px-2 py-1">
      {{ t('parent.aboutChild', { name }) }} {{ a.note }}
    </p>
    <div v-if="a.domains.length" class="flex flex-wrap gap-1">
      <span v-for="dm in a.domains" :key="dm.en" class="sc-chip-neutral">{{ areaName(dm.en, dm.bm) }}</span>
    </div>
    <div v-if="a.photos.length" class="grid grid-cols-3 sm:grid-cols-4 gap-2 pt-1">
      <button v-for="p in a.photos" :key="p.id" class="relative aspect-square rounded-lg overflow-hidden bg-sc-n100"
              @click="emit('open', { file_id: p.file_id, title: a.title, closeup: p.closeup, date: a.date })">
        <img :src="`/api/files/${p.file_id}?thumb=1`" :alt="a.title" class="w-full h-full object-cover" loading="lazy" />
        <span v-if="p.closeup" class="absolute bottom-1 left-1 sc-chip-honey text-[10px]">⭐ {{ t('activities.closeup') }}</span>
      </button>
    </div>
  </article>
</template>
