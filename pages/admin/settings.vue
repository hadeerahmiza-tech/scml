<script setup>
definePageMeta({ title: 'Settings' })
const { t } = useLang()
const { user } = useAuth()
// These settings are policy for every branch, so only a super admin changes them.
const iAmSuper = computed(() => user.value?.role === 'SUPER_ADMIN')
const { data: s, refresh } = await useFetch('/api/admin/settings')
const busy = ref(null); const ok = ref(''); const err = ref('')

async function save(key, value) {
  err.value = ''; busy.value = key
  try {
    await $fetch('/api/admin/settings', { method: 'PUT', body: { [key]: value } })
    ok.value = 'Saved.'
    await refresh()
    setTimeout(() => (ok.value = ''), 2500)
  } catch (e) { err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value = null }
}

const fever = ref(''); watchEffect(() => { fever.value = s.value?.fever_threshold ?? '' })
const groupName = ref(""); watchEffect(() => { groupName.value = s.value?.group_name ?? "" })
</script>

<template>
  <div class="space-y-4 max-w-2xl">
    <h1 class="text-xl font-semibold">Settings</h1>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section class="sc-card p-4">
      <div class="flex items-center gap-4">
        <div>
          <h2 class="font-semibold text-sc-n900">Devices</h2>
          <p class="sc-hint">Register the NFC reader when it arrives, and assign cards from a child's or staff member's profile.</p>
        </div>
        <NuxtLink to="/admin/devices" class="sc-btn-secondary ml-auto shrink-0">Manage devices</NuxtLink>
      </div>
    </section>

    <section class="sc-card p-4">
      <div class="flex items-center gap-4">
        <div>
          <h2 class="font-semibold text-sc-n900">Greetings</h2>
          <p class="sc-hint">The messages shown on the kiosk screen when someone taps in.</p>
        </div>
        <NuxtLink to="/admin/greetings" class="sc-btn-secondary ml-auto shrink-0">Manage greetings</NuxtLink>
      </div>
    </section>

    <p v-if="!iAmSuper" class="sc-card border-sc-info bg-[#E7F1F4] text-sc-info-700 p-3 text-[13px]">
      ℹ {{ t('settings.superOnly') }}
    </p>

    <fieldset :disabled="!iAmSuper" class="space-y-4 min-w-0">
    <section class="sc-card p-4">
      <div class="flex items-start gap-4">
        <div class="min-w-0 flex-1">
          <h2 class="font-semibold text-sc-n900">Photo uploads</h2>
          <p class="sc-hint mt-1">
            Turn this off to stop teachers and admins uploading activity or profile photos —
            everything else keeps working. Useful while photo storage is being set up.
          </p>
          <p class="text-[12px] mt-2" :class="s?.storageConnected ? 'text-sc-success-700' : 'text-sc-warning-700'">
            Storage: <strong>{{ s?.storageKind }}</strong>
            <span v-if="!s?.storageConnected"> — uploads will fail even if this is on</span>
          </p>
        </div>
        <button
          class="relative w-12 h-7 rounded-full shrink-0 transition-colors"
          :class="s?.photos_enabled ? 'bg-sc-orange-700' : 'bg-sc-n300'"
          :disabled="busy==='photos_enabled'"
          role="switch" :aria-checked="s?.photos_enabled"
          @click="save('photos_enabled', !s.photos_enabled)">
          <span class="absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform"
                :class="s?.photos_enabled ? 'translate-x-5' : 'translate-x-0.5'" />
        </button>
      </div>
    </section>

    <section class="sc-card p-4">
      <h2 class="font-semibold text-sc-n900 mb-1">Attendance mode</h2>
      <p class="sc-hint mb-3">
        <strong>Manual</strong> — no reader; the kiosk opens straight to the class grid (use this until the Arduino is installed).
        <strong>Hybrid</strong> — the reader leads, with manual entry always available beside it.
        <strong>Device</strong> — the reader leads; manual entry is an explicit override.
      </p>
      <div class="flex gap-2">
        <button v-for="m in ['MANUAL','HYBRID','DEVICE']" :key="m"
                class="px-3 py-1.5 rounded-full text-[13px] border"
                :class="s?.attendance_mode===m ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'border-sc-n300 text-sc-n700'"
                :disabled="busy==='attendance_mode'"
                @click="save('attendance_mode', m)">{{ m }}</button>
      </div>
    </section>

    <section class="sc-card p-4">
      <h2 class="font-semibold text-sc-n900 mb-1">Fever threshold</h2>
      <p class="sc-hint mb-3">A temperature at or above this is flagged and staff are notified immediately.</p>
      <div class="flex gap-2 items-center">
        <input v-model="fever" type="number" step="0.1" min="34" max="42" class="sc-input w-28 tnum" />
        <span class="text-sc-n500">°C</span>
        <button class="sc-btn-primary h-9" :disabled="busy==='fever_threshold'" @click="save('fever_threshold', Number(fever))">Save</button>
      </div>
    </section>

    <section class="sc-card p-4">
      <h2 class="font-semibold text-sc-n900 mb-1">Group name</h2>
      <p class="sc-hint mb-3">The name for the whole group, shown on the login page and printed exports. Each branch's own name is set under Branches.</p>
      <div class="flex gap-2 items-center">
        <input v-model="groupName" class="sc-input flex-1" />
        <button class="sc-btn-primary h-9" :disabled="busy==='group_name'" @click="save('group_name', groupName)">Save</button>
      </div>
    </section>
    </fieldset>
  </div>
</template>
