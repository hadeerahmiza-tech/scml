<script setup>
/**
 * The RPA laid out like the paper form, in the colours and logo of the branch it belongs
 * to, ready to print or save as PDF. No app frame around it.
 */
const props = defineProps({ url: { type: String, required: true } })
const { t, dateLocale, locale } = useLang()
const { data, error } = await useFetch(props.url)

const a = computed(() => data.value?.activity)
const p = computed(() => data.value?.plan || {})
const shades = computed(() => brandShades(a.value?.centre?.color))
const logo = computed(() => a.value?.centre?.logo_file_id
  ? `/api/files/${a.value.centre.logo_file_id}`
  : '/img/logo/sicomel-logo-transparent.png')

const fmt = (d, o) => new Date(d).toLocaleDateString(dateLocale.value, { ...o, timeZone: 'UTC' })
const rows = computed(() => {
  if (!a.value) return []
  const domains = a.value.domains.map((d) => (locale.value === 'ms' ? d.bm : d.en)).join(', ')
  return [
    ['day', fmt(a.value.date, { weekday: 'long' })],
    ['date', fmt(a.value.date, { day: '2-digit', month: '2-digit', year: 'numeric' })],
    ['age_group', p.value.age_group],
    // Written ahead and not yet recorded: left for the teacher to fill in by hand.
    ['children', a.value.children == null ? '' : t('rpa.nChildren', { n: a.value.children })],
    ['theme', p.value.theme],
    ['title', a.value.title],
    ['domain', domains],
    ['prior_knowledge', p.value.prior_knowledge],
    ['objectives', p.value.objectives],
    ['materials', p.value.materials],
    ['space', p.value.space],
    ['steps', p.value.steps],
    ['observation_notes', p.value.observation_notes],
    ['reflection', p.value.reflection],
  ]
})
const reviewedOn = computed(() => p.value.reviewed_at
  && new Date(p.value.reviewed_at).toLocaleDateString(dateLocale.value, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kuala_Lumpur' }))

function printPage() { window.print() }
useHead({ title: computed(() => a.value ? `RPA — ${a.value.title}` : 'RPA') })
</script>

<template>
  <div class="rpa-page min-h-screen bg-sc-n100 print:bg-white py-6 print:py-0"
       :style="{ '--b': shades[700], '--b50': shades[50], '--bbase': shades.base }">
    <div class="no-print max-w-[210mm] mx-auto mb-4 px-4 flex gap-2 justify-end">
      <button class="sc-btn-secondary h-9" @click="$router.back()">← {{ t('common.back') }}</button>
      <button class="sc-btn-primary h-9" @click="printPage">🖨 {{ t('rpa.print') }}</button>
    </div>

    <p v-if="error" class="max-w-[210mm] mx-auto text-sc-danger-700 px-4">⚠ {{ error.data?.message || error.message }}</p>

    <article v-if="a" class="sheet bg-white mx-auto shadow print:shadow-none">
      <header class="flex items-center gap-4 pb-3 mb-4 border-b-4" :style="{ borderColor: 'var(--bbase)' }">
        <img :src="logo" :alt="a.centre.name" class="h-16 w-auto max-w-[45%] object-contain" />
        <div class="ml-auto text-right">
          <div class="text-[13px] font-semibold" :style="{ color: 'var(--b)' }">{{ a.centre.name }}</div>
          <div class="text-[12px] text-sc-n500">{{ a.child || a.classroom || '' }}</div>
        </div>
      </header>

      <h1 class="text-center text-[20px] font-extrabold tracking-wide uppercase mb-4" :style="{ color: 'var(--b)' }">
        {{ t('rpa.formTitle') }}
      </h1>

      <table class="w-full border-collapse text-[13px] leading-snug">
        <tbody>
          <tr v-for="[key, value] in rows" :key="key">
            <th class="label">{{ t('rpa.f.' + key) }}</th>
            <td class="whitespace-pre-line">{{ value || '' }}</td>
          </tr>
        </tbody>
      </table>

      <footer class="mt-8 text-[13px] space-y-3">
        <div class="font-semibold" :style="{ color: 'var(--b)' }">{{ t('rpa.f.reviewedBy') }} :</div>
        <div class="flex gap-2"><span class="w-16">{{ t('rpa.f.name') }}</span>: <span class="line">{{ p.reviewed_by || '' }}</span></div>
        <div class="flex gap-2"><span class="w-16">{{ t('rpa.f.date') }}</span>: <span class="line">{{ reviewedOn || '' }}</span></div>
      </footer>
    </article>
  </div>
</template>

<style scoped>
.sheet { width: 210mm; min-height: 297mm; padding: 14mm 16mm; }
.label {
  width: 32%; text-align: left; vertical-align: top; font-weight: 600;
  background: var(--b50); color: var(--b);
}
th, td { border: 1px solid var(--bbase); padding: 6px 8px; vertical-align: top; }
.line { flex: 1; border-bottom: 1px dotted #9ca3af; min-height: 1.2em; }
.rpa-page { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
tr { break-inside: avoid; }
@media print {
  .no-print { display: none !important; }
  .sheet { width: auto; min-height: 0; padding: 0; }
}
</style>
<style>
@page { size: A4; margin: 14mm 16mm; }
</style>
