<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ layout: 'family' })
const { data: incidents, refresh } = await useFetch('/api/parent/incidents')
const busy = ref(null)
const sev = { MINOR:'sc-chip-neutral', MODERATE:'sc-chip-warning', SERIOUS:'sc-chip-danger' }
async function ack(partyId) {
  busy.value = partyId
  try { await $fetch('/api/parent/incident-ack', { method:'POST', body:{ partyId } }); await refresh() }
  finally { busy.value = null }
}
</script>
<template>
  <div class="space-y-4">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">{{ t('pinc.title') }}</h1>
      <p class="sc-hint">{{ t('pinc.sub') }}</p>
    </div>
    <article v-for="i in incidents" :key="i.id" class="sc-card p-4" style="border-radius:12px">
      <div class="flex items-center gap-2 flex-wrap mb-2">
        <span :class="sev[i.severity]">{{ t('incSeverity.' + i.severity) }}</span>
        <strong class="text-sc-ink">{{ t('incType.' + i.type) }}</strong>
        <span v-if="i.first_aid" class="sc-chip-warning">{{ t('pinc.firstAid') }}</span>
        <span class="text-[12px] text-sc-n500 ml-auto">{{ new Date(i.happened_at).toLocaleString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
      </div>
      <p class="text-[14px] text-sc-n700">{{ i.description }}</p>
      <p v-if="i.action_taken" class="text-[13px] text-sc-n700 bg-sc-n50 rounded-md p-2 mt-2"><strong>{{ t('pinc.whatWeDid') }}</strong> {{ i.action_taken }}</p>

      <div v-for="m in i.myChildren" :key="m.partyId" class="mt-3 border-t border-sc-n200 pt-2">
        <div class="text-[13px]"><strong>{{ m.name }}</strong> — {{ t('partyRole.' + m.role) }}</div>
        <div v-if="m.injury" class="text-[13px] text-sc-danger-700">{{ m.injury }}</div>
        <button v-if="!m.acknowledged" class="sc-btn-primary w-full mt-2" :disabled="busy===m.partyId" @click="ack(m.partyId)">
          {{ t('pinc.iHaveRead') }}
        </button>
        <p v-else class="sc-chip-success mt-2">✓ {{ t('pinc.confirmed') }}</p>
      </div>

      <p v-if="i.others.length" class="text-[12px] text-sc-n500 mt-2">
        {{ t('pinc.alsoInvolved') }} {{ i.others.map(o => (o.name || t('pinc.anotherChild')) + ' (' + t('partyRole.' + o.role) + ')').join(', ') }}
      </p>
    </article>
    <p v-if="!incidents?.length" class="sc-card p-8 text-center text-sc-n500" style="border-radius:12px">
      {{ t('pinc.none') }}
    </p>
  </div>
</template>
