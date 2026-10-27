<script setup>
const { user } = useAuth()
onMounted(() => navigateTo(user.value?.role === 'PARENT' ? '/parent' : '/admin'))
</script>
<template><div class="p-8 text-sc-n500">{{ useLang().t('common.loading') }}</div></template>
