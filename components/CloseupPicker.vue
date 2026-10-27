<script setup>
/** Optional close-ups of one child in an activity, shown only to that child's parents. */
defineProps({
  consent: { type: Boolean, default: false },
  files: { type: Array, default: () => [] },
  max: { type: Number, default: 2 },
  preview: { type: Function, required: true },
})
defineEmits(['pick', 'drop'])
const { t: tt } = useLang()
</script>

<template>
  <div class="mt-1.5">
    <p v-if="!consent" class="sc-hint text-[11px]">{{ tt('activities.noConsent') }}</p>
    <div v-else class="flex items-center gap-1.5 flex-wrap">
      <div v-for="(file, i) in files" :key="i" class="relative">
        <img :src="preview(file)" alt="" class="w-10 h-10 object-cover rounded border border-sc-n200" />
        <button type="button" class="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-sc-danger-700 text-white
                       text-[10px] grid place-items-center" :title="tt('act.removePhoto')" @click="$emit('drop', i)">×</button>
      </div>
      <label v-if="files.length < max" class="sc-btn-ghost h-7 text-[12px] cursor-pointer">
        📷 {{ tt('activities.closeup') }} ({{ files.length }}/{{ max }})
        <input type="file" accept="image/*" multiple class="hidden" @change="$emit('pick', $event)" />
      </label>
    </div>
  </div>
</template>
