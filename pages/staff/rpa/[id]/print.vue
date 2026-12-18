<script setup>
/** The printed RPA of an activity. */
definePageMeta({ layout: false })
const route = useRoute()
</script>

<template>
  <RpaSheet :url="`/api/staff/activities/${route.params.id}/rpa`" />
</template>
