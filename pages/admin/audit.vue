<script setup>
const { t, dateLocale } = useLang()
// Action codes in the viewer's language; a code with no wording yet shows as plain words.
const actionLabel = (a) => { const s = t('auditAction.' + a); return s === a ? a.replaceAll('_', ' ').toLowerCase() : s }
definePageMeta({ title: 'nav.auditLog' })
const f = reactive({ q: '', severity: '', action: '', actor: '', from: '', to: '', includeInfo: false })
const { data, refresh } = await useFetch('/api/admin/audit', { query: f })
const open = ref(null)
const sev = { CRITICAL: 'sc-chip-danger', WARNING: 'sc-chip-warning', NOTICE: 'sc-chip-neutral', INFO: 'sc-chip-info' }
const icon = { CRITICAL: '⛔', WARNING: '⚠', NOTICE: '•', INFO: 'ℹ' }
function fields(row) {
  const keys = new Set([...Object.keys(row.before || {}), ...Object.keys(row.after || {})])
  return [...keys].map(k => ({ k, was: row.before?.[k], now: row.after?.[k] }))
}
function reset() { Object.assign(f, { q:'', severity:'', action:'', actor:'', from:'', to:'', includeInfo:false }) }
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('nav.auditLog') }}</h1>
      <span class="sc-chip-neutral">{{ t('audit.entries', { n: data?.total || 0 }) }}</span>
      <a href="/api/admin/export?report=audit" class="sc-btn-secondary ml-auto">↧ {{ t('children.exportBtn') }}</a>
    </div>
    <p class="sc-hint">{{ t('audit.hint') }}</p>

    <div class="sc-card p-3 grid md:grid-cols-6 gap-3 items-end">
      <div class="md:col-span-2">
        <label class="sc-label" for="q">{{ t('common.search') }}</label>
        <input id="q" v-model="f.q" class="sc-input" :placeholder="t('audit.searchPlaceholder')" />
      </div>
      <div><label class="sc-label" for="sv">{{ t('audit.severity') }}</label>
        <select id="sv" v-model="f.severity" class="sc-input">
          <option value="">{{ t('common.all') }}</option><option value="CRITICAL">{{ t('severity.CRITICAL') }}</option><option value="WARNING">{{ t('severity.WARNING') }}</option><option value="NOTICE">{{ t('severity.NOTICE') }}</option><option value="INFO">{{ t('severity.INFO') }}</option>
        </select>
      </div>
      <div><label class="sc-label" for="ac">{{ t('audit.who') }}</label><input id="ac" v-model="f.actor" class="sc-input" :placeholder="t('common.name')" /></div>
      <div><label class="sc-label" for="fr">{{ t('audit.from') }}</label><input id="fr" v-model="f.from" type="date" class="sc-input" /></div>
      <div><label class="sc-label" for="to">{{ t('audit.to') }}</label><input id="to" v-model="f.to" type="date" class="sc-input" /></div>
      <div class="md:col-span-6 flex items-center gap-4">
        <label class="flex items-center gap-2 text-[13px]"><input type="checkbox" v-model="f.includeInfo" /> {{ t('audit.includeInfo') }}</label>
        <button class="sc-btn-secondary h-8 ml-auto" @click="reset">{{ t('audit.clearFilters') }}</button>
      </div>
    </div>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>{{ t('audit.when') }}</th><th>{{ t('audit.who') }}</th><th>{{ t('audit.action') }}</th><th>{{ t('audit.record') }}</th><th>{{ t('audit.severity') }}</th><th></th></tr></thead>
        <tbody>
          <template v-for="r in data?.rows" :key="r.id">
            <tr>
              <td class="tnum text-sc-n500 whitespace-nowrap">{{ new Date(r.created_at).toLocaleString(dateLocale, { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit', timeZone:'Asia/Kuala_Lumpur' }) }}</td>
              <td>
                <div class="text-sc-n900">{{ r.actor_name }}</div>
                <div class="text-[12px] text-sc-n500">{{ t('roleName.' + r.actor_role) }}</div>
              </td>
              <td class="font-medium text-sc-n900">{{ actionLabel(r.action) }}</td>
              <td>
                <span class="text-sc-n900">{{ r.entity_label || '—' }}</span>
                <span class="text-[12px] text-sc-n500 block">{{ t('auditEntity.' + r.entity) }}</span>
              </td>
              <td><span :class="sev[r.severity]">{{ icon[r.severity] }} {{ t('severity.' + r.severity) }}</span></td>
              <td class="text-right">
                <button v-if="r.before || r.after || r.reason" class="sc-btn-ghost h-8"
                        @click="open = open===r.id ? null : r.id">{{ open===r.id ? t('audit.hide') : t('audit.detail') }}</button>
              </td>
            </tr>
            <tr v-if="open===r.id" class="bg-sc-n50">
              <td colspan="6" class="!h-auto py-3">
                <div v-if="r.reason" class="mb-3 text-[13px]"><strong>{{ t('audit.reasonGiven') }}</strong> {{ r.reason }}</div>
                <table v-if="r.before || r.after" class="text-[13px] border border-sc-n200 bg-white rounded-md overflow-hidden">
                  <thead><tr><th class="px-3 py-1.5 bg-sc-n100 text-left">{{ t('audit.field') }}</th><th class="px-3 py-1.5 bg-sc-n100 text-left">{{ t('audit.was') }}</th><th class="px-3 py-1.5 bg-sc-n100 text-left">{{ t('audit.now') }}</th></tr></thead>
                  <tbody>
                    <tr v-for="x in fields(r)" :key="x.k" class="border-t border-sc-n200">
                      <td class="px-3 py-1.5 font-medium">{{ x.k }}</td>
                      <td class="px-3 py-1.5 text-sc-n500 line-through">{{ x.was ?? '—' }}</td>
                      <td class="px-3 py-1.5 text-sc-n900">{{ x.now ?? '—' }}</td>
                    </tr>
                  </tbody>
                </table>
                <div class="text-[12px] text-sc-n500 mt-2">IP {{ r.ip || '—' }} · {{ r.user_agent || t('audit.noUserAgent') }}</div>
              </td>
            </tr>
          </template>
          <tr v-if="!data?.rows?.length"><td colspan="6" class="text-center py-10 text-sc-n500">{{ t('audit.none') }}</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
