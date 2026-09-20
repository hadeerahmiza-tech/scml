<script setup>
definePageMeta({ layout: 'auth', title: 'Change password' })
const { user, fetchMe } = useAuth()
const { t } = useLang()

const current = ref(''); const next = ref(''); const confirm = ref('')
const busy = ref(false); const err = ref('')

// Latched on entry. Without this, saving flips `must_change_pw` to false and the
// form re-renders as the voluntary "enter your current password" version for a
// moment before navigation completes — which looks like being asked twice.
// A plain ref, not a computed: it captures the state once, at setup, and then
// stops tracking. Set during SSR too, so the server renders the right form.
const forced = ref(!!user.value?.must_change_pw)
const done = ref(false)

const home = computed(() =>
  user.value?.role === 'PARENT' ? '/parent' : user.value?.role === 'TEACHER' ? '/teacher' : '/admin')

async function submit() {
  err.value = ''
  if (next.value !== confirm.value) { err.value = 'The two new passwords do not match.'; return }
  busy.value = true
  try {
    await $fetch('/api/auth/change-password', { method: 'POST', body: { current: current.value, next: next.value } })
    done.value = true                 // freeze the form before the state changes underneath it
    await fetchMe()
    await navigateTo(home.value)
  } catch (e) {
    err.value = e?.data?.message || 'Could not change the password.'
    done.value = false
  } finally { busy.value = false }
}
</script>

<template>
  <div class="w-full max-w-md">
    <div class="text-center mb-6">
      <img src="/img/logo/sicomel-logo-transparent.png" alt="Si Comel" class="h-16 w-auto mx-auto mb-3" />
      <h1 class="font-brand text-2xl text-sc-ink">
        {{ forced ? 'Choose your own password' : t('account.changePassword') }}
      </h1>
      <p v-if="forced && !done" class="sc-hint mt-1">
        Your account was set up with a starting password. Pick one only you know before carrying on.
      </p>
    </div>

    <!-- success state, shown while navigating away -->
    <div v-if="done" class="sc-card p-6 text-center space-y-2">
      <div class="text-3xl">✓</div>
      <p class="font-medium text-sc-n900">Password saved</p>
      <p class="sc-hint">Taking you to your dashboard…</p>
    </div>

    <form v-else class="sc-card p-6 space-y-4" @submit.prevent="submit">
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
      <button class="sc-btn-primary w-full" :disabled="busy || !next || !confirm">
        {{ busy ? t('common.saving') : t('common.save') }}
      </button>
      <NuxtLink v-if="!forced" :to="home" class="block text-center text-[13px] text-sc-n500">Cancel</NuxtLink>
    </form>
  </div>
</template>
