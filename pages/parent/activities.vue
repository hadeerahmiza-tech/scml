<script setup>
definePageMeta({ layout: 'family' })
const { t, dateLocale, locale } = useLang()
// Each child's progress, which also gives the list of children to choose between.
const { data: kids } = await useFetch('/api/parent/progress')
const { childId } = useBrand()
const kid = computed(() => (kids.value || []).find((k) => k.id === childId.value) || kids.value?.[0])

// Today's activities and the latest three come with the screen; older ones on request.
const { data: first } = await useFetch('/api/parent/activities', {
  query: computed(() => ({ childId: kid.value?.id })),
})
const older = ref([]); const moreLeft = ref(null); const loading = ref(false)
watch(() => kid.value?.id, () => { older.value = []; moreLeft.value = null })
const earlier = computed(() => [...(first.value?.rows || []), ...older.value])
const hasMore = computed(() => moreLeft.value ?? first.value?.more ?? false)
async function showMore() {
  loading.value = true
  try {
    const r = await $fetch('/api/parent/activities', { query: { childId: kid.value.id, offset: earlier.value.length } })
    older.value.push(...r.rows); moreLeft.value = r.more
  } finally { loading.value = false }
}

// PERMATA areas carry both names; the chosen language leads.
const areaName = (en, bm) => (locale.value === 'ms' ? bm || en : en)
const areaOther = (en, bm) => (locale.value === 'ms' ? en : bm)
const levelChip = { ACHIEVED: 'sc-chip-success', DEVELOPING: 'sc-chip-warning', EMERGING: 'sc-chip-neutral' }
const open = ref(null)    // { file_id, title, closeup, date } while a photo is enlarged
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">{{ t('nav.activities') }}</h1>
      <p v-if="kid" class="sc-hint">{{ t('pact.sub', { name: kid.nickname }) }}</p>
    </div>
    <ParentChildPicker :kids="kids || []" />

    <p v-if="!kids?.length" class="sc-card p-8 text-center text-sc-n500" style="border-radius:12px">{{ t('parent.noChildren') }}</p>

    <template v-if="kid">
      <section class="space-y-3">
        <h2 class="font-brand text-lg text-sc-ink">{{ t('pact.today') }}</h2>
        <ParentActivityCard v-for="a in first?.today || []" :key="a.id" :a="a" :name="kid.nickname" @open="open = $event" />
        <p v-if="!first?.today?.length" class="sc-card p-4 text-[13px] text-sc-n500" style="border-radius:12px">{{ t('pact.noneToday') }}</p>
      </section>

      <section class="space-y-3">
        <h2 class="font-brand text-lg text-sc-ink">{{ t('pact.recent') }}</h2>
        <ParentActivityCard v-for="a in earlier" :key="a.id" :a="a" :name="kid.nickname" @open="open = $event" />
        <p v-if="!earlier.length" class="sc-card p-4 text-[13px] text-sc-n500" style="border-radius:12px">{{ t('pact.none') }}</p>
        <button v-if="hasMore" class="sc-btn-secondary w-full" :disabled="loading" @click="showMore">
          {{ loading ? t('common.loading') : t('pact.showMore') }}
        </button>
      </section>

      <!-- progress: where they are in each PERMATA area, and the teachers' notes behind it -->
      <section id="perkembangan" class="sc-card p-4" style="border-radius:12px">
        <h2 class="font-brand text-lg text-sc-ink mb-1">{{ t('parent.childProgress', { name: kid.nickname }) }}</h2>
        <p class="sc-hint mb-3">{{ t('ph.permataWhere', { name: kid.nickname }) }}</p>
        <!-- on a phone the bar takes its own line under the area and level; wider, all three share one row -->
        <div v-if="kid.summary.length" class="space-y-3 sm:space-y-2">
          <div v-for="p in kid.summary" :key="p.code" class="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5">
            <div class="flex-1 min-w-0 sm:flex-none sm:w-40 sm:shrink-0">
              <div class="text-[13px] font-medium text-sc-n900">{{ areaName(p.domain, p.bm) }}</div>
              <div class="text-[11px] text-sc-n500">{{ areaOther(p.domain, p.bm) }}</div>
            </div>
            <div class="order-last sm:order-none basis-full sm:basis-auto sm:flex-1 h-2.5 bg-sc-n100 rounded-full overflow-hidden">
              <div class="h-full rounded-full transition-all"
                   :class="p.score===3 ? 'bg-sc-success' : p.score===2 ? 'bg-sc-honey' : 'bg-sc-n300'"
                   :style="{ width: (p.score/3*100) + '%' }" />
            </div>
            <span :class="levelChip[p.level]" class="sm:w-36 justify-center shrink-0 whitespace-nowrap">{{ t('progress.' + p.level.toLowerCase()) }}</span>
          </div>
        </div>
        <p v-else class="text-sc-n500 text-[13px]">{{ t('ph.noObservations') }}</p>

        <details v-if="kid.notes.length" class="mt-3">
          <summary class="text-[13px] text-sc-orange-700 cursor-pointer">{{ t('ph.teacherNotes', { n: kid.notes.length }) }}</summary>
          <ul class="mt-2 space-y-3">
            <li v-for="o in kid.notes" :key="o.id" class="border-l-2 border-sc-orange pl-3">
              <div class="text-[13px]"><strong>{{ areaName(o.domain, o.bm) }}</strong> — <span class="text-sc-n500">{{ t('progress.' + o.level.toLowerCase()) }}</span></div>
              <p v-if="o.note" class="text-[13px] text-sc-n700">{{ o.note }}</p>
              <div v-if="o.photos?.length" class="flex gap-2 mt-1.5 flex-wrap">
                <a v-for="f in o.photos" :key="f" :href="`/api/files/${f}`" target="_blank" rel="noopener">
                  <img :src="`/api/files/${f}?thumb=1`" alt="" class="w-16 h-16 rounded-md object-cover border border-sc-n200" loading="lazy" />
                </a>
              </div>
              <div class="text-[11px] text-sc-n500">{{ new Date(o.observed_on).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</div>
            </li>
          </ul>
        </details>
      </section>
    </template>

    <div v-if="open" class="fixed inset-0 bg-black/80 grid place-items-center p-4 z-50" @click="open = null">
      <div class="w-full" :class="open.closeup ? 'max-w-3xl' : 'max-w-lg'">
        <img :src="`/api/files/${open.file_id}`" :alt="open.title" class="w-full max-h-[80vh] object-contain rounded-xl" />
        <div class="text-white mt-2 text-center">
          <div class="font-semibold">{{ open.title }}<span v-if="open.closeup" class="ml-2 sc-chip-honey text-[11px]">⭐ {{ t('activities.closeup') }}</span></div>
          <div class="text-[13px] opacity-80">{{ new Date(open.date).toLocaleDateString(dateLocale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>
