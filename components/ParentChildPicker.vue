<script setup>
/**
 * Which child a parent screen is about, for a family with more than one. The choice is
 * shared (useBrand), so it carries from one parent screen to the next — and it starts on
 * the first child given, the eldest, when nothing has been chosen yet.
 */
const props = defineProps({ kids: { type: Array, default: () => [] } })
const { childId } = useBrand()
watchEffect(() => {
  if (props.kids.length && !props.kids.some((k) => k.id === childId.value)) childId.value = props.kids[0].id
})
</script>

<template>
  <div v-if="kids.length > 1" class="flex gap-2 overflow-x-auto pb-1">
    <button v-for="k in kids" :key="k.id"
      class="flex items-center gap-2 px-3 py-2 rounded-full border whitespace-nowrap transition-colors"
      :class="childId === k.id ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-semibold' : 'bg-white border-sc-n200 text-sc-n700'"
      @click="childId = k.id">
      <ChildAvatar :name="k.nickname" :file-id="k.photo_file_id" :size="28" />
      {{ k.nickname }}
    </button>
  </div>
</template>
