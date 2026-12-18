<script setup>
/** The RPA of an activity already recorded (written after, or written ahead and attached). */
definePageMeta({ title: 'rpa.title' })
const route = useRoute()
</script>

<template>
  <RpaForm kind="activity" :id="route.params.id" />
</template>
