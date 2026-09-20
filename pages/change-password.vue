<script setup>
definePageMeta({ layout: 'auth' })
const { user, fetchMe } = useAuth()
const current = ref(''); const next = ref(''); const confirm = ref('')
const busy = ref(false); const err = ref('')
const forced = computed(() => !!user.value?.must_change_pw)

async function submit() {
  err.value = ''
  if (next.value !== confirm.value) { err.value = 'The two new passwords do not match.'; return }
  busy.value = true
  try {
    await $fetch('/api/auth/change-password', { method: 'POST', body: { current: current.value, next: next.value } })
    await fetchMe()
    await navigateTo(user.value?.role === 'PARENT' ? '/parent' : user.value?.role === 'TEACHER' ? '/teacher' : '/admin')
  } catch (e) { err.value = e?.data?.message || 'Could not change the password.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="w-full max-w-md">
    <div class="text-center mb-6">
      <img src="/img/logo/sicomel-logo-transparent.png" alt="Si Comel" class="h-16 w-auto mx-auto mb-3" />
      <h1 class="font-brand text-2xl text-sc-ink">{{ forced ? 'Choose your own password' : 'Change password' }}</h1>
      <p v-if="forced" class="sc-hint mt-1">Your account was set up with a starting password. Pick one only you know before carrying on.</p>
    </div>
    <form class="sc-card p-6 space-y-4" @submit.prevent="submit">
      <div v-if="!forced">
        <label class="sc-label" for="cu">Current password</label>
        <input id="cu" v-model="current" type="password" class="sc-input" autocomplete="current-password" />
      </div>
      <div>
        <label class="sc-label" for="nx">New password</label>
        <input id="nx" v-model="next" type="password" class="sc-input" autocomplete="new-password" />
        <p class="sc-hint mt-1">At least 8 characters.</p>
      </div>
      <div>
        <label class="sc-label" for="cf">Repeat the new password</label>
        <input id="cf" v-model="confirm" type="password" class="sc-input" autocomplete="new-password" />
      </div>
      <p v-if="err" class="sc-chip-danger w-full justify-start">⚠ {{ err }}</p>
      <button class="sc-btn-primary w-full" :disabled="busy || !next || !confirm">{{ busy ? 'Saving…' : 'Save password' }}</button>
    </form>
  </div>
</template>
