<script setup>
const { user, fetchMe } = useAuth()
const { locale } = useLang()
const { data: publicSettings } = await usePublicSettings()
const { brand } = useBrand()
const askLanguage = ref(false)

// Only ask signed-in people who have never chosen, and only once.
watchEffect(() => {
  askLanguage.value = !!user.value && !user.value.language
})
async function chosen() {
  askLanguage.value = false
  await fetchMe()
}
useHead(() => ({
  htmlAttrs: {
    lang: locale.value === 'ms' ? 'ms-MY' : 'en',
    // The branch's own colour, when it has one; otherwise main.css's orange stands.
    style: brandCssVars(brand.value?.color) || undefined,
  },
  title: publicSettings.value?.centre_name || 'Si Comel',
}))
</script>

<template>
  <div>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <LanguagePicker v-if="askLanguage" @done="chosen" />
    <CardReaderNotice />
    <TempRangeWarning />
  </div>
</template>
