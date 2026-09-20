<script setup>
const { user, fetchMe } = useAuth()
const { locale } = useLang()
const askLanguage = ref(false)

// Only ask signed-in people who have never chosen, and only once.
watchEffect(() => {
  askLanguage.value = !!user.value && !user.value.language
})
async function chosen() {
  askLanguage.value = false
  await fetchMe()
}
useHead(() => ({ htmlAttrs: { lang: locale.value === 'ms' ? 'ms-MY' : 'en' } }))
</script>

<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <LanguagePicker v-if="askLanguage" @done="chosen" />
  </div>
</template>
