<script setup>
defineProps({ size: { type: Number, default: 16 }, slashed: { type: Boolean, default: false } })
</script>

<!-- Line-art eye, drawn to sit with the other console glyphs rather than an emoji. -->
<template>
  <svg :width="size" :height="size" viewBox="0 0 20 20" fill="none" aria-hidden="true"
       stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M1.8 10S4.9 4.6 10 4.6 18.2 10 18.2 10 15.1 15.4 10 15.4 1.8 10 1.8 10Z" />
    <circle cx="10" cy="10" r="2.4" />
    <path v-if="slashed" d="M3.5 3.5l13 13" />
  </svg>
</template>
