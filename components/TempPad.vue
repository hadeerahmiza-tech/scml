<script setup>
/**
 * A large number pad for typing a forehead reading on the kiosk tablet, so nobody has to
 * wait for the on-screen keyboard. Readings are always NN.N, so the point goes in by
 * itself: 3 → 6 → 6 reads 36.6.
 */
const model = defineModel({ type: String, default: '' })
const { t } = useLang()

function press(k) {
  let v = model.value
  if (k === 'del') { model.value = v.slice(0, -1); return }
  if (k === 'clear') { model.value = ''; return }
  if (k === '.') { if (!v.includes('.') && v.length) model.value = v + '.'; return }
  // One decimal place, two whole digits: nothing more is a body temperature.
  if (v.includes('.')) { if (v.split('.')[1].length < 1) model.value = v + k; return }
  if (v.length === 2) { model.value = v + '.' + k; return }
  model.value = v + k
}
const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del']
</script>

<template>
  <div>
    <div class="sc-input h-16 text-4xl tnum flex items-center justify-center font-semibold"
         :class="tempWrong(model) && 'border-sc-danger-700'" aria-live="polite">
      {{ model || '—' }}<span class="text-xl text-sc-n500 ml-1">°C</span>
    </div>
    <p v-if="tempWrong(model)" class="text-[13px] text-sc-danger-700 mt-1">⚠ {{ t('kiosk.tempRange') }}</p>
    <div class="grid grid-cols-3 gap-2 mt-3">
      <button v-for="k in keys" :key="k" type="button"
              class="h-14 rounded-lg border border-sc-n300 bg-white text-2xl font-semibold text-sc-n900 active:bg-sc-orange-50"
              :aria-label="k === 'del' ? t('kiosk.padDelete') : k"
              @click="press(k)" @contextmenu.prevent="k === 'del' && press('clear')">
        {{ k === 'del' ? '⌫' : k }}
      </button>
    </div>
  </div>
</template>
