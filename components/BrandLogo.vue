<script setup>
/**
 * The signed-in person's branch logo, or the group's own when the branch has none (or
 * the person is a super admin, who answers for every branch).
 */
const { user } = useAuth()
const brand = computed(() => user.value?.brand)
const src = computed(() => brand.value?.logo_file_id
  ? `/api/files/${brand.value.logo_file_id}`
  : '/img/logo/sicomel-logo-transparent.png')
</script>

<template>
  <img :src="src" :alt="brand?.name || 'Si Comel'" class="object-contain" />
</template>
