<script setup>
definePageMeta({ layout: 'auth' })
const { login } = useAuth()
const { t } = useLang()
const { data: publicSettings } = await usePublicSettings()
const email = ref(''); const password = ref(''); const err = ref(''); const busy = ref(false)
const cfg = useRuntimeConfig().public
const demos = [
  { role: 'ADMIN', name: 'Puan Rosnah', email: 'admin@sicomel.test', password: 'Admin@123' },
  { role: 'TEACHER', name: 'Cikgu Aina', email: 'teacher@sicomel.test', password: 'Teacher@123' },
  { role: 'PARENT', name: 'Encik Hafiz', email: 'parent@sicomel.test', password: 'Parent@123' },
]
function fill(d, go = false) {
  email.value = d.email; password.value = d.password; err.value = ''
  if (go) submit()
}
async function submit() {
  err.value = ''; busy.value = true
  try { await login(email.value, password.value) }
  catch (e) { err.value = e?.data?.message || t('loginPage.couldNotSignIn') }
  finally { busy.value = false }
}
</script>

<template>
  <div class="w-full max-w-md">
    <div class="text-center mb-6">
      <img src="/img/logo/sicomel-logo-transparent.png" alt="Si Comel" class="h-20 w-auto mx-auto mb-3" />
      <h1 class="font-brand text-2xl text-sc-ink">{{ t('login.title', { name: publicSettings?.group_name || 'Si Comel' }) }}</h1>
    </div>

    <form class="sc-card p-6 space-y-4" @submit.prevent="submit">
      <div>
        <label class="sc-label" for="email">{{ t('login.email') }}</label>
        <input id="email" v-model="email" type="email" class="sc-input" autocomplete="username" required />
      </div>
      <div>
        <label class="sc-label" for="pw">{{ t('login.password') }}</label>
        <input id="pw" v-model="password" type="password" class="sc-input" autocomplete="current-password" required />
      </div>
      <p v-if="err" class="sc-chip-danger w-full justify-start">⚠ {{ err }}</p>
      <button class="sc-btn-primary w-full" :disabled="busy">{{ busy ? t('login.signingIn') : t('login.signIn') }}</button>
    </form>

    <div v-if="cfg.demoLogin" class="mt-6">
      <div class="flex items-center gap-3 mb-3 text-[12px] text-sc-n500">
        <div class="h-px flex-1 bg-sc-n200" />{{ t('loginPage.demoAccounts') }}<div class="h-px flex-1 bg-sc-n200" />
      </div>
      <div class="grid grid-cols-3 gap-2">
        <button v-for="d in demos" :key="d.role" type="button"
          class="sc-card p-3 text-left hover:border-sc-orange transition-colors"
          @click="fill(d)" @dblclick="fill(d, true)">
          <div class="text-[13px] font-semibold text-sc-n900">{{ t('roleName.' + d.role) }}</div>
          <div class="text-[11px] text-sc-n500 truncate">{{ d.name }}</div>
          <div class="text-[11px] text-sc-orange-700 mt-1">{{ t('loginPage.tapToFill') }}</div>
        </button>
      </div>
      <p class="sc-hint text-center mt-2">{{ t('loginPage.tapHint') }}</p>
    </div>
  </div>
</template>
