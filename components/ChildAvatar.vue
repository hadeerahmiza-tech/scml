<script setup>
const props = defineProps({
  name: { type: String, default: '' },
  fileId: { type: [Number, null], default: null },
  size: { type: Number, default: 40 },
  ring: { type: Boolean, default: false },
})
const initials = computed(() =>
  (props.name || '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase())
const failed = ref(false)
</script>

<!-- Hexagon is the one kindergarten flourish the design system allows on avatars. -->
<template>
  <div class="sc-hex grid place-items-center shrink-0 overflow-hidden"
       :class="ring && 'ring-2 ring-sc-honey'"
       :style="{ width: size + 'px', height: size + 'px' }">
    <img v-if="fileId && !failed" :src="`/api/files/${fileId}?thumb=1`" :alt="name"
         class="w-full h-full object-cover" loading="lazy" @error="failed = true" />
    <span v-else class="font-bold text-sc-warning-700" :style="{ fontSize: Math.max(9, size * 0.3) + 'px' }">
      {{ initials }}
    </span>
  </div>
</template>
