<script setup>
const { setLocale, locales, t } = useLang()
const emit = defineEmits(['done'])
const busy = ref(null)
async function pick(code) {
  busy.value = code
  await setLocale(code)
  emit('done')
}
</script>

<!-- Shown once, at first sign-in, before anything else. -->
<template>
  <div class="fixed inset-0 z-[60] grid place-items-center p-4"
       style="background: radial-gradient(1200px 600px at 50% -10%, rgb(var(--sc-honey-100)), rgb(var(--sc-honey-50)))">
    <div class="sc-card p-6 w-full max-w-sm text-center" style="border-radius:12px">
      <img src="/img/logo/sicomel-logo-transparent.png" alt="Si Comel" class="h-16 w-auto mx-auto mb-4" />
      <h1 class="font-brand text-xl text-sc-ink mb-1">Pilih bahasa anda</h1>
      <p class="text-[13px] text-sc-n500 mb-5">Choose your language</p>

      <div class="space-y-2">
        <button v-for="l in locales" :key="l.code"
          class="w-full flex items-center gap-3 p-3 rounded-lg border border-sc-n300 hover:border-sc-orange
                 hover:bg-sc-orange-50 transition-colors text-left"
          :disabled="busy" @click="pick(l.code)">
          <span class="w-10 h-10 rounded-full bg-sc-honey-100 text-sc-warning-700 grid place-items-center font-bold text-[13px]">
            {{ l.short }}
          </span>
          <span class="font-medium text-sc-n900">{{ l.label }}</span>
          <span class="ml-auto text-sc-orange-700">→</span>
        </button>
      </div>

      <p class="text-[12px] text-sc-n500 mt-4">
        Anda boleh menukarnya bila-bila masa di bar atas.<br />
        You can change this at any time from the bar at the top.
      </p>
    </div>
  </div>
</template>
