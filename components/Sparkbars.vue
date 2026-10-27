<script setup>
const { t, dateLocale } = useLang()
const props = defineProps({ data: { type: Array, default: () => [] }, height: { type: Number, default: 56 } })
const max = computed(() => Math.max(1, ...props.data.map(d => d.count)))
</script>
<template>
  <div class="flex items-end gap-1" :style="{ height: height + 'px' }">
    <div v-for="d in data" :key="d.date" class="flex-1 rounded-t-sm bg-sc-orange/70 hover:bg-sc-orange transition-colors min-w-[3px]"
         :style="{ height: Math.max(2, (d.count / max) * height) + 'px' }"
         :title="t('dash.checkedInOn', { date: new Date(d.date).toLocaleDateString(dateLocale, { timeZone: 'Asia/Kuala_Lumpur' }), n: d.count })" />
  </div>
</template>
