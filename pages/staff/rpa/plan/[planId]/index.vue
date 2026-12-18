<script setup>
/** An RPA by its own id: one written ahead, still waiting for its activity. */
definePageMeta({ title: 'rpa.title' })
const route = useRoute()
</script>

<template>
  <RpaForm :key="route.params.planId" kind="plan" :id="route.params.planId" />
</template>
