<script setup>
/**
 * Let a child who was checked out earlier today back in — back from a clinic appointment,
 * lunch with a parent. A reason is required: one of the presets from Settings, or Other
 * with one typed. A temperature on the way back in is optional.
 * Used by the kiosk and the attendance register.
 */
const props = defineProps({
  child: { type: Object, required: true },   // a board row
  reasons: { type: Array, default: () => [] },
})
const emit = defineEmits(['done', 'error'])
const { t } = useLang()

const reason = ref('')
const note = ref('')
const temp = ref('')
const busy = ref(false)
// The temperature is optional, but one typed must be a real reading — and a child whose
// last reading was a fever (e.g. sent home with it) needs a new one to come back in.
const tempNeeded = computed(() => !!props.child.is_fever)
const ready = computed(() => !!reason.value && (reason.value !== 'OTHER' || note.value.trim().length >= 3)
  && !tempWrong(temp.value) && (!tempNeeded.value || !!String(temp.value).trim()))

const { confirmTemp } = useTempCheck()
async function submit() {
  if (!ready.value) return
  if (temp.value && !(await confirmTemp(temp.value))) { temp.value = ''; return }
  busy.value = true
  try {
    const r = await $fetch('/api/staff/reenter', {
      method: 'POST',
      body: {
        childId: props.child.id, reason: reason.value,
        note: reason.value === 'OTHER' ? note.value : null, celsius: temp.value || null,
        outOfRangeOk: tempOutOfRange(temp.value),
      },
    })
    emit('done', r)
  } catch (e) { emit('error', e?.data?.message || t('reentry.couldNot')) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="rounded-lg border border-sc-n200 p-3 space-y-3">
    <h3 class="font-semibold text-sc-n900">{{ t('reentry.title') }}</h3>
    <div>
      <span class="sc-label">{{ t('reentry.why') }} <RequiredTag /></span>
      <div class="flex flex-wrap gap-2">
        <button v-for="r in [...reasons, 'OTHER']" :key="r" type="button"
                class="px-3 py-2 rounded-lg border text-sm font-medium transition-colors"
                :class="reason === r ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'bg-white border-sc-n300 text-sc-n700 hover:border-sc-n400'"
                :aria-pressed="reason === r"
                @click="reason = reason === r ? '' : r">
          {{ r === 'OTHER' ? t('reentryReason.OTHER') : reentryReasonName(t, r) }}
        </button>
      </div>
    </div>
    <div v-if="reason === 'OTHER'">
      <label class="sc-label" for="bk-note">{{ t('reentry.typeReason') }} <RequiredTag /></label>
      <input id="bk-note" v-model="note" class="sc-input" maxlength="500" required
             :placeholder="t('reentry.typePlaceholder')" />
    </div>
    <div>
      <label class="sc-label" for="bk-temp">{{ t('kiosk.temperatureC') }} <RequiredTag v-if="tempNeeded" /></label>
      <input id="bk-temp" v-model="temp" inputmode="decimal" class="sc-input h-12 text-xl tnum w-40" placeholder="36.6"
             :class="tempWrong(temp) && 'border-sc-danger-700'" :aria-invalid="tempWrong(temp)" />
      <p v-if="tempWrong(temp)" class="text-[13px] text-sc-danger-700 mt-1">⚠ {{ t('kiosk.tempRange') }}</p>
      <p v-else-if="tempNeeded" class="text-[13px] text-sc-danger-700 mt-1">🌡 {{ t('reentry.feverTempNeeded', { temp: child.temperature }) }}</p>
      <p v-else class="sc-hint mt-1">{{ t('reentry.tempHint') }}</p>
    </div>
    <p v-if="!ready" class="sc-hint">{{ t('common.fillRequired') }}</p>
    <button class="sc-btn-primary w-full h-12" :disabled="busy || !ready" @click="submit">
      ↩ {{ busy ? t('common.saving') : t('reentry.letBackIn') }}
    </button>
  </div>
</template>
