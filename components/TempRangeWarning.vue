<script setup>
/**
 * "Temperature too high / too low: check again and call the supervisor." Opens over
 * everything when a typed reading is outside 34.0–42.0 °C (useTempCheck). Staff either
 * take it again, or save it anyway: then it is kept, marked, and the admins are told.
 */
const { t } = useLang()
const { pending, answer } = useTempCheck()
const high = computed(() => (pending.value?.celsius ?? 0) > 42)
</script>

<template>
  <div v-if="pending" class="fixed inset-0 z-[85] grid place-items-center p-4 bg-black/50" role="alertdialog" aria-live="assertive">
    <div class="sc-card shadow-xl p-6 sm:p-8 max-w-md w-full text-center border-4 border-sc-danger-700 bg-[#FCEAE7]">
      <div class="text-6xl mb-2" aria-hidden="true">🌡️</div>
      <h2 class="font-brand text-2xl sm:text-3xl text-sc-danger-700 tnum">
        {{ t(high ? 'tempCheck.tooHigh' : 'tempCheck.tooLow', { c: pending.celsius.toFixed(1) }) }}
      </h2>
      <p class="text-lg text-sc-danger-700 mt-3 font-medium">{{ t('tempCheck.body') }}</p>
      <div class="flex flex-col gap-2 mt-6">
        <button class="sc-btn-primary h-14 text-lg" @click="answer(false)">↻ {{ t('tempCheck.checkAgain') }}</button>
        <button class="sc-btn-secondary h-12 border-sc-danger-700 text-sc-danger-700" @click="answer(true)">{{ t('tempCheck.saveAnyway') }}</button>
      </div>
      <p class="text-[13px] text-sc-n700 mt-3">{{ t('tempCheck.saveAnywayHint') }}</p>
    </div>
  </div>
</template>
