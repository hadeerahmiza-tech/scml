<script setup>
// "(Required)" / "(Wajib)" after a label, so a parent can see at a glance what must not be
// left blank. Pair it with `required` on the input so screen readers announce it too.
const { t } = useLang()
</script>
<template>
  <span class="text-sc-danger-700 font-semibold whitespace-nowrap">({{ t('common.requiredTag') }})</span>
</template>
