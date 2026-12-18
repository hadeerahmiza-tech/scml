<script setup>
/**
 * Every RPA in the teacher's classes: those written ahead and still waiting for their
 * activity, and those of activities already recorded. Staff only.
 */
definePageMeta({ title: 'rpa.list' })
const { t, dateLocale } = useLang()
const { data, error } = await useFetch('/api/staff/rpa')
const show = ref('ALL')

const plans = computed(() => (data.value?.plans || []).filter((p) =>
  show.value === 'ALL' || (show.value === 'WAITING' ? !p.activity_id : show.value === 'TO_REVIEW' ? !p.reviewed : p.activity_id)))
const counts = computed(() => {
  const all = data.value?.plans || []
  return { ALL: all.length, WAITING: all.filter((p) => !p.activity_id).length, RECORDED: all.filter((p) => p.activity_id).length, TO_REVIEW: all.filter((p) => !p.reviewed).length }
})
const fmt = (d) => d && new Date(d).toLocaleDateString(dateLocale.value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const link = (p) => (p.activity_id ? `/staff/rpa/${p.activity_id}` : `/staff/rpa/plan/${p.id}`)
</script>

<template>
  <div class="space-y-4 max-w-3xl">
    <div class="flex items-start gap-3 flex-wrap">
      <div class="min-w-0 flex-1">
        <h1 class="text-xl font-semibold">{{ t('rpa.list') }}</h1>
        <p class="sc-hint">{{ t('rpa.listHint') }}</p>
      </div>
      <NuxtLink to="/staff/rpa/new" class="sc-btn-primary h-9">＋ {{ t('rpa.writeAhead') }}</NuxtLink>
    </div>
    <p v-if="error" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ error.data?.message || error.message }}</p>

    <div class="flex gap-2 flex-wrap">
      <button v-for="k in ['ALL', 'WAITING', 'RECORDED', 'TO_REVIEW']" :key="k" type="button"
              class="px-3 py-1.5 rounded-full text-[13px] border"
              :class="show === k ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'border-sc-n300 text-sc-n700'"
              @click="show = k">
        {{ t('rpa.filter.' + k) }} <span class="opacity-60">{{ counts[k] }}</span>
      </button>
    </div>

    <p v-if="!plans.length" class="sc-card p-4 text-sc-n500 text-[14px]">{{ t('rpa.none') }}</p>
    <ul v-else class="space-y-2">
      <li v-for="p in plans" :key="p.id">
        <NuxtLink :to="link(p)" class="sc-card p-3 flex items-center gap-3 hover:border-sc-orange">
          <div class="min-w-0 flex-1">
            <div class="font-medium text-sc-n900 truncate">{{ p.title || '—' }}</div>
            <div class="text-[12px] text-sc-n500">{{ fmt(p.date) }}<template v-if="p.classroom"> · {{ p.classroom }}</template></div>
          </div>
          <span :class="p.activity_id ? 'sc-chip-neutral' : 'sc-chip-warning'">
            {{ p.activity_id ? t('rpa.recorded') : t('rpa.waiting') }}
          </span>
          <span v-if="p.reviewed" class="sc-chip-success">✓ {{ t('rpa.state.REVIEWED') }}</span>
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>
