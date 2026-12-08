<script setup>
/**
 * A child's temperature is at or above the fever threshold: a teacher must decide.
 *
 *  - Send home: choose who is taking them (the same people allowed to collect them as at
 *    check-out), and they are checked out now.
 *  - Let them stay: an override, recorded under the teacher's name.
 *
 * "Decide later" only closes the pop-up on this tablet. The child stays ringed in red on
 * the board, and opening them there brings the pop-up back.
 */
const props = defineProps({
  // { attendance_id, id (child), nickname, temperature }
  child: { type: Object, required: true },
})
const emit = defineEmits(['done', 'later'])
const { t } = useLang()

const step = ref('ask')          // ask | home | stay
const busy = ref(false)
const err = ref('')
const people = ref([])
const loadingPeople = ref(false)
const who = ref('')
const other = ref('')
const whoResolved = computed(() => (who.value === '__other__' ? other.value.trim() : who.value))

async function goHome() {
  step.value = 'home'; err.value = ''
  if (people.value.length) return
  loadingPeople.value = true
  try {
    const r = await $fetch('/api/staff/pickups', { query: { childId: props.child.id } })
    const list = []
    for (const g of (r.guardians || [])) if (g.can_pickup) list.push({ name: g.name, relationship: g.relationship })
    for (const p of (r.pickups || [])) if (p.is_active) list.push({ name: p.name, relationship: p.relationship })
    people.value = list
  } catch { /* fall back to typing the name */ }
  finally { loadingPeople.value = false }
}

async function decide(decision) {
  busy.value = true; err.value = ''
  try {
    await $fetch('/api/staff/fever-decision', {
      method: 'POST',
      body: { attendanceId: props.child.attendance_id, decision, pickedUpBy: decision === 'SEND_HOME' ? whoResolved.value : undefined },
    })
    emit('done', { decision, who: whoResolved.value })
  } catch (e) {
    err.value = e?.data?.message || t('kiosk.couldNotSave')
    // Someone else answered it on another screen: nothing left to decide here.
    if (e?.statusCode === 409) setTimeout(() => emit('done', { decision: null }), 2500)
  } finally { busy.value = false }
}
</script>

<template>
  <div class="fixed inset-0 bg-black/60 grid place-items-center p-4 z-[65]" role="alertdialog" aria-modal="true">
    <div class="sc-card sc-modal w-full max-w-md p-5 sm:p-6 border-4 border-sc-danger-700 space-y-4">
      <div class="text-center">
        <div class="text-5xl" aria-hidden="true">🌡️</div>
        <h2 class="font-brand text-2xl text-sc-danger-700 mt-1">{{ t('fever.title', { name: child.nickname }) }}</h2>
        <p class="text-3xl font-semibold text-sc-danger-700 tnum mt-1">{{ child.temperature }} °C</p>
        <p class="text-[14px] text-sc-n700 mt-2">{{ t('fever.body') }}</p>
      </div>

      <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>

      <template v-if="step === 'ask'">
        <button class="sc-btn-primary w-full h-14 text-lg" :disabled="busy" @click="goHome">🏠 {{ t('fever.sendHome') }}</button>
        <button class="sc-btn-secondary w-full h-12" :disabled="busy" @click="step = 'stay'; err = ''">{{ t('fever.letStay', { name: child.nickname }) }}</button>
        <button class="sc-btn-ghost w-full h-10 text-[13px]" :disabled="busy" @click="emit('later')">{{ t('fever.later') }}</button>
      </template>

      <template v-else-if="step === 'home'">
        <div>
          <label class="sc-label">{{ t('fever.whoTakes') }}</label>
          <div v-if="loadingPeople" class="text-[13px] text-sc-n500 py-2">{{ t('common.loading') }}</div>
          <template v-else>
            <div v-if="people.length" class="flex flex-wrap gap-2 mb-2">
              <button v-for="p in people" :key="p.name" type="button"
                      class="px-4 py-2 rounded-lg border text-sm font-medium"
                      :class="who === p.name ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'bg-white border-sc-n300 text-sc-n700'"
                      @click="who = who === p.name ? '' : p.name; other = ''">
                {{ p.name }}<span class="font-normal text-[12px] ml-1 opacity-60">{{ t('rel.' + p.relationship) }}</span>
              </button>
              <button type="button" class="px-4 py-2 rounded-lg border text-sm font-medium"
                      :class="who === '__other__' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'bg-white border-sc-n300 text-sc-n700'"
                      @click="who = who === '__other__' ? '' : '__other__'">{{ t('kiosk.other') }}</button>
            </div>
            <input v-if="!people.length || who === '__other__'" v-model="other" class="sc-input" :placeholder="t('kiosk.collectorName')" />
          </template>
        </div>
        <button class="sc-btn-primary w-full h-12" :disabled="busy || !whoResolved" @click="decide('SEND_HOME')">
          {{ whoResolved ? t('fever.confirmHome', { who: whoResolved }) : t('fever.sendHome') }}
        </button>
        <button class="sc-btn-ghost w-full h-10" :disabled="busy" @click="step = 'ask'">← {{ t('common.back') }}</button>
      </template>

      <template v-else>
        <p class="sc-chip-warning w-full justify-start text-[13px]">{{ t('fever.overrideWarning') }}</p>
        <button class="sc-btn-secondary w-full h-12 border-sc-danger-700 text-sc-danger-700" :disabled="busy" @click="decide('ALLOW')">
          {{ t('fever.confirmStay', { name: child.nickname }) }}
        </button>
        <button class="sc-btn-ghost w-full h-10" :disabled="busy" @click="step = 'ask'">← {{ t('common.back') }}</button>
      </template>
    </div>
  </div>
</template>
