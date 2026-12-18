<script setup>
/** The printed RPA of one written ahead. */
definePageMeta({ layout: false })
const route = useRoute()
</script>

<template>
  <RpaSheet :url="`/api/staff/rpa/${route.params.planId}`" />
</template>
