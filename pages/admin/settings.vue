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

// The PIN to leave the check-in screen on the kiosk tablet. Only ever sent, never shown.
const kioskPin = ref('')
const kioskPinValid = computed(() => /^\d{4,8}$/.test(kioskPin.value))
async function saveKioskPin(pin) {
  err.value = ''; busy.value = 'kiosk_pin'
  try {
    await $fetch('/api/admin/kiosk-pin', { method: 'PUT', body: { pin } })
    kioskPin.value = ''
    ok.value = t('people.saved')
    await refresh()
    setTimeout(() => (ok.value = ''), 2500)
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = null }
}
// Card sign-in: withdraw every tablet's approval at once (a lost tablet, a staff change).
async function resetTablets() {
  if (!confirm(t('settings.cardTabletsResetConfirm'))) return
  err.value = ''; busy.value = 'tablets'
  try {
    await $fetch('/api/admin/kiosk-tablets-reset', { method: 'POST' })
    ok.value = t('settings.cardTabletsResetDone')
    setTimeout(() => (ok.value = ''), 4000)
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = null }
}
const groupName = ref(""); watchEffect(() => { groupName.value = s.value?.group_name ?? "" })

// Re-entry: the preset reasons staff pick from when a checked-out child comes back.
const reasons = ref([]); watchEffect(() => { reasons.value = [...(s.value?.reentry_reasons || [])] })
const newReason = ref('')
const reasonsChanged = computed(() => JSON.stringify(reasons.value) !== JSON.stringify(s.value?.reentry_reasons || []))
function addReason() {
  const r = newReason.value.trim()
  if (r && !reasons.value.some((x) => x.toLowerCase() === r.toLowerCase())) reasons.value.push(r)
  newReason.value = ''
}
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

    <section class="sc-card p-4 space-y-3">
      <div class="flex items-start gap-4">
        <div class="min-w-0 flex-1">
          <h2 class="font-semibold text-sc-n900">{{ t('reentry.settingTitle') }}</h2>
          <p class="sc-hint mt-1">{{ t('reentry.settingHint') }}</p>
        </div>
        <button
          class="relative w-12 h-7 rounded-full shrink-0 transition-colors"
          :class="s?.reentry_enabled ? 'bg-sc-orange-700' : 'bg-sc-n300'"
          :disabled="busy==='reentry_enabled'"
          role="switch" :aria-checked="s?.reentry_enabled" :aria-label="t('reentry.settingTitle')"
          @click="save('reentry_enabled', !s.reentry_enabled)">
          <span class="absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform"
                :class="s?.reentry_enabled ? 'translate-x-5' : 'translate-x-0.5'" />
        </button>
      </div>
      <div v-if="s?.reentry_enabled" class="border-t border-sc-n200 pt-3 space-y-2">
        <h3 class="text-sm font-medium text-sc-n700">{{ t('reentry.presetReasons') }}</h3>
        <p class="sc-hint">{{ t('reentry.presetHint') }}</p>
        <div class="flex flex-wrap gap-2">
          <span v-for="(r, i) in reasons" :key="r" class="sc-chip-honey text-[13px] py-1">
            {{ reentryReasonName(t, r) }}
            <button type="button" class="ml-1 opacity-70 hover:opacity-100" :aria-label="t('common.remove') + ' ' + reentryReasonName(t, r)"
                    @click="reasons.splice(i, 1)">✕</button>
          </span>
          <span class="sc-chip-neutral text-[13px] py-1">{{ t('reentryReason.OTHER') }} · {{ t('reentry.alwaysOffered') }}</span>
        </div>
        <div class="flex gap-2 items-center">
          <input v-model="newReason" class="sc-input flex-1" maxlength="60" :placeholder="t('reentry.addPlaceholder')" @keyup.enter="addReason" />
          <button class="sc-btn-secondary h-9" :disabled="!newReason.trim() || reasons.length >= 12" @click="addReason">{{ t('common.add') }}</button>
        </div>
        <button class="sc-btn-primary h-9" :disabled="!reasonsChanged || busy==='reentry_reasons'" @click="save('reentry_reasons', reasons)">{{ t('common.save') }}</button>
      </div>
    </section>

    <section class="sc-card p-4">
      <h2 class="font-semibold text-sc-n900 mb-1">{{ t('settings.kioskPin') }}</h2>
      <p class="sc-hint mb-2">{{ t('settings.kioskPinHint') }}</p>
      <p class="text-[13px] mb-3" :class="s?.kiosk_pin_set ? 'text-sc-success-700' : 'text-sc-warning-700'">
        {{ s?.kiosk_pin_set ? '🔒 ' + t('settings.kioskPinSet') : '⚠ ' + t('settings.kioskPinNotSet') }}
      </p>
      <div class="flex flex-wrap gap-2 items-center">
        <input v-model="kioskPin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8"
               class="sc-input w-40 tnum tracking-widest" :placeholder="t('settings.kioskPinPlaceholder')" :aria-label="t('settings.kioskPin')" />
        <button class="sc-btn-primary h-9" :disabled="busy==='kiosk_pin' || !kioskPinValid" @click="saveKioskPin(kioskPin)">{{ t('common.save') }}</button>
        <button v-if="s?.kiosk_pin_set" class="sc-btn-ghost h-9" :disabled="busy==='kiosk_pin'" @click="saveKioskPin('')">{{ t('settings.kioskPinClear') }}</button>
      </div>
    </section>

    <section v-if="iAmSuper" class="sc-card p-4">
      <h2 class="font-semibold text-sc-n900 mb-1">{{ t('settings.cardTablets') }}</h2>
      <p class="sc-hint mb-3">{{ t('settings.cardTabletsHint') }}</p>
      <button class="sc-btn-secondary h-9" :disabled="busy==='tablets'" @click="resetTablets">{{ t('settings.cardTabletsReset') }}</button>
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
