<script setup>
const { user, fetchMe } = useAuth()
definePageMeta({ title: 'My profile', layout: computed(() => useAuth().user.value?.role === 'PARENT' ? 'family' : 'default') })
const { data: me, refresh } = await useFetch('/api/auth/profile')
const f = reactive({ full_name: '', phone: '' })
watchEffect(() => { if (me.value) { f.full_name = me.value.full_name; f.phone = me.value.phone || '' } })
const busy = ref(false); const ok = ref(''); const err = ref('')
async function save() {
  ok.value = ''; err.value = ''; busy.value = true
  try {
    await $fetch('/api/auth/profile', { method: 'PUT', body: { ...f } })
    ok.value = 'Saved.'
    await Promise.all([refresh(), fetchMe()])
  } catch (e) { err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-4 max-w-2xl">
    <h1 class="text-xl font-semibold">My profile</h1>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section class="sc-card p-5 space-y-3">
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="fn">Full name</label>
          <input id="fn" v-model="f.full_name" class="sc-input" />
        </div>
        <div>
          <label class="sc-label" for="ph">Phone</label>
          <input id="ph" v-model="f.phone" class="sc-input tnum" placeholder="012-345 6789" />
        </div>
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="em">Email</label>
          <input id="em" :value="me?.email" class="sc-input bg-sc-n100" disabled />
          <p class="sc-hint mt-1">This is your sign-in name. Ask an admin to change it.</p>
        </div>
        <div>
          <label class="sc-label" for="ro">Role</label>
          <input id="ro" :value="me?.role" class="sc-input bg-sc-n100" disabled />
        </div>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.full_name.trim()" @click="save">
        {{ busy ? 'Saving…' : 'Save changes' }}
      </button>
    </section>

    <section v-if="me?.classrooms?.length" class="sc-card p-5">
      <h2 class="font-semibold mb-2">My classrooms</h2>
      <div class="flex flex-wrap gap-2">
        <span v-for="c in me.classrooms" :key="c" class="sc-chip-honey">{{ c }}</span>
      </div>
    </section>

    <section v-if="me?.children?.length" class="sc-card p-5">
      <h2 class="font-semibold mb-2">My children</h2>
      <ul class="space-y-1">
        <li v-for="c in me.children" :key="c.id" class="text-[13px]">
          <strong class="text-sc-n900">{{ c.name }}</strong>
          <span class="text-sc-n500"> — you are their {{ c.relationship.toLowerCase() }}</span>
        </li>
      </ul>
    </section>

    <section class="sc-card p-5">
      <h2 class="font-semibold mb-1">Security</h2>
      <p class="sc-hint mb-3">Last signed in {{ me?.last_login_at ? new Date(me.last_login_at).toLocaleString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) : '—' }}</p>
      <NuxtLink to="/change-password" class="sc-btn-secondary">Change my password</NuxtLink>
    </section>
  </div>
</template>
