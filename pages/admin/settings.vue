<script setup>
definePageMeta({ title: 'nav.settings' })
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
    ok.value = t('people.saved')
    await refresh()
    setTimeout(() => (ok.value = ''), 2500)
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = null }
}

const fever = ref(''); watchEffect(() => { fever.value = s.value?.fever_threshold ?? '' })
const groupName = ref(""); watchEffect(() => { groupName.value = s.value?.group_name ?? "" })
</script>

<template>
  <div class="space-y-4 max-w-2xl">
    <h1 class="text-xl font-semibold">{{ t('nav.settings') }}</h1>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section class="sc-card p-4">
      <div class="flex items-center gap-4">
        <div>
          <h2 class="font-semibold text-sc-n900">{{ t('nav.devices') }}</h2>
          <p class="sc-hint">{{ t('settings.devicesHint') }}</p>
        </div>
        <NuxtLink to="/admin/devices" class="sc-btn-secondary ml-auto shrink-0">{{ t('settings.manageDevices') }}</NuxtLink>
      </div>
    </section>

    <section class="sc-card p-4">
      <div class="flex items-center gap-4">
        <div>
          <h2 class="font-semibold text-sc-n900">{{ t('nav.greetings') }}</h2>
          <p class="sc-hint">{{ t('settings.greetingsHint') }}</p>
        </div>
        <NuxtLink to="/admin/greetings" class="sc-btn-secondary ml-auto shrink-0">{{ t('settings.manageGreetings') }}</NuxtLink>
      </div>
    </section>

    <p v-if="!iAmSuper" class="sc-card border-sc-info bg-[#E7F1F4] text-sc-info-700 p-3 text-[13px]">
      ℹ {{ t('settings.superOnly') }}
    </p>

    <fieldset :disabled="!iAmSuper" class="space-y-4 min-w-0">
    <section class="sc-card p-4">
      <div class="flex items-start gap-4">
        <div class="min-w-0 flex-1">
          <h2 class="font-semibold text-sc-n900">{{ t('settings.photoUploads') }}</h2>
          <p class="sc-hint mt-1">
            {{ t('settings.photoHint') }}
          </p>
          <p class="text-[12px] mt-2" :class="s?.storageConnected ? 'text-sc-success-700' : 'text-sc-warning-700'">
            {{ t('settings.storage') }} <strong>{{ s?.storageKind }}</strong>
            <span v-if="!s?.storageConnected"> — {{ t('settings.storageMissing') }}</span>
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
      <h2 class="font-semibold text-sc-n900 mb-1">{{ t('settings.attendanceMode') }}</h2>
      <p class="sc-hint mb-3">
        <strong>{{ t('settings.modeMANUAL') }}</strong> — {{ t('settings.modeManualHint') }}
        <strong>{{ t('settings.modeHYBRID') }}</strong> — {{ t('settings.modeHybridHint') }}
        <strong>{{ t('settings.modeDEVICE') }}</strong> — {{ t('settings.modeDeviceHint') }}
      </p>
      <div class="flex gap-2">
        <button v-for="m in ['MANUAL','HYBRID','DEVICE']" :key="m"
                class="px-3 py-1.5 rounded-full text-[13px] border"
                :class="s?.attendance_mode===m ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'border-sc-n300 text-sc-n700'"
                :disabled="busy==='attendance_mode'"
                @click="save('attendance_mode', m)">{{ t('settings.mode' + m) }}</button>
      </div>
    </section>

    <section class="sc-card p-4">
      <h2 class="font-semibold text-sc-n900 mb-1">{{ t('settings.feverThreshold') }}</h2>
      <p class="sc-hint mb-3">{{ t('settings.feverHint') }}</p>
      <div class="flex gap-2 items-center">
        <input v-model="fever" type="number" step="0.1" min="34" max="42" class="sc-input w-28 tnum" />
        <span class="text-sc-n500">°C</span>
        <button class="sc-btn-primary h-9" :disabled="busy==='fever_threshold'" @click="save('fever_threshold', Number(fever))">{{ t('common.save') }}</button>
      </div>
    </section>

    <section class="sc-card p-4">
      <h2 class="font-semibold text-sc-n900 mb-1">{{ t('settings.groupName') }}</h2>
      <p class="sc-hint mb-3">{{ t('settings.groupNameHint') }}</p>
      <div class="flex gap-2 items-center">
        <input v-model="groupName" class="sc-input flex-1" />
        <button class="sc-btn-primary h-9" :disabled="busy==='group_name'" @click="save('group_name', groupName)">{{ t('common.save') }}</button>
      </div>
    </section>
    </fieldset>
  </div>
</template>
