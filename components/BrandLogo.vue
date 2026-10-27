<script setup>
/**
 * The branch logo in force (useBrand), or the group's own when the branch has none (or
 * the person is a super admin, who answers for every branch).
 */
const { brand } = useBrand()
const src = computed(() => brand.value?.logo_file_id
  ? `/api/files/${brand.value.logo_file_id}`
  : '/img/logo/sicomel-logo-transparent.png')
</script>

<template>
  <img :src="src" :alt="brand?.name || 'Si Comel'" class="object-contain" />
</template>
