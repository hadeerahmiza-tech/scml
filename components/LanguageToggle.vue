<script setup>
// persist: false where nobody is signed in yet (the login page), so there is no account to save to
defineProps({ persist: { type: Boolean, default: true } })
const { locale, setLocale, locales, t } = useLang()
</script>

<!-- Two-state switch in the top bar; the choice is saved to the account. -->
<template>
  <div class="flex items-center rounded-md border border-sc-n300 overflow-hidden h-9" role="group" :aria-label="t('layout.language')">
    <button v-for="l in locales" :key="l.code"
      class="px-2.5 h-full text-[12px] font-semibold transition-colors"
      :class="locale === l.code ? 'bg-sc-orange-700 text-white' : 'bg-white text-sc-n700 hover:bg-sc-n50'"
      :aria-pressed="locale === l.code" :title="l.label"
      @click="setLocale(l.code, persist)">
      {{ l.short }}
    </button>
  </div>
</template>
