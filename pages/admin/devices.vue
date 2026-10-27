<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ title: 'nav.devices' })
const { data: devices, refresh } = await useFetch('/api/admin/devices')
const show = ref(false); const busy = ref(false); const err = ref('')
const { centres, multi: multiBranch, soleCentreId } = await useCentres()
const f = reactive({ name: '', location: '', centre_id: soleCentreId.value })
const newKey = ref(null)   // { id, key } — shown once

async function create() {
  err.value = ''; busy.value = true
  try {
    const r = await $fetch('/api/admin/devices', { method: 'POST', body: { ...f } })
    newKey.value = { name: f.name, key: r.key }
    f.name = ''; f.location = ''; show.value = false
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('devices.couldNotRegister') }
  finally { busy.value = false }
}
async function regenerate(d) {
  if (!confirm(t('devices.regenerateConfirm', { name: d.name }))) return
  const r = await $fetch('/api/admin/devices/regenerate', { method: 'POST', body: { id: d.id } })
  newKey.value = { name: d.name, key: r.key }
  await refresh()
}
async function toggle(d) {
  const verb = d.is_active ? 'revoke' : 're-enable'
  if (!confirm(verb === 'revoke' ? t('devices.revokeConfirm', { name: d.name }) : t('devices.reEnableConfirm', { name: d.name }))) return
  await $fetch('/api/admin/devices/toggle', { method: 'POST', body: { id: d.id, active: !d.is_active } })
  await refresh()
}
</script>

<template>
  <div class="space-y-4 max-w-3xl">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('devices.title') }}</h1>
      <span class="sc-chip-neutral">{{ devices?.length || 0 }}</span>
      <button class="sc-btn-primary ml-auto" @click="show = !show">{{ show ? t('common.close') : '+ ' + t('devices.registerDevice') }}</button>
    </div>
    <p class="sc-hint">{{ t('devices.hintPre') }} <code>/api/device/scan</code>, <code>/api/device/temperature</code> {{ t('devices.hintAnd') }} <code>/api/device/heartbeat</code>, {{ t('devices.hintWithKey') }} <code>X-Device-Key</code> {{ t('devices.hintHeader') }}</p>

    <div v-if="newKey" class="sc-card p-4 border-sc-warning-700 bg-sc-honey-100">
      <h2 class="font-semibold text-sc-warning-700 mb-1">{{ t('devices.keyShownOnce', { name: newKey.name }) }}</h2>
      <p class="sc-hint mb-2">{{ t('devices.keyHint') }}</p>
      <code class="block bg-white rounded-md p-2 text-[13px] break-all select-all">{{ newKey.key }}</code>
      <button class="sc-btn-secondary h-8 mt-2" @click="newKey = null">{{ t('devices.doneCopied') }}</button>
    </div>

    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section v-if="show" class="sc-card p-4 space-y-3">
      <div class="grid sm:grid-cols-2 gap-3">
        <BranchPicker v-if="multiBranch" v-model="f.centre_id" :centres="centres" id="dv-branch" />
        <div><label class="sc-label" for="dn">{{ t('common.name') }}</label><input id="dn" v-model="f.name" class="sc-input" placeholder="e.g. Pintu Depan" /></div>
        <div><label class="sc-label" for="dl">{{ t('devices.location') }}</label><input id="dl" v-model="f.location" class="sc-input" :placeholder="t('devices.locationPlaceholder')" /></div>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.name.trim()" @click="create">{{ t('devices.registerAndGenerate') }}</button>
    </section>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>{{ t('common.name') }}</th><th>{{ t('devices.location') }}</th><th>{{ t('common.status') }}</th><th>{{ t('devices.lastSeen') }}</th><th>{{ t('devices.firmware') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="d in devices" :key="d.id">
            <td class="font-medium text-sc-n900">{{ d.name }}</td>
            <td class="text-sc-n500">{{ d.location || '—' }}</td>
            <td>
              <span v-if="!d.is_active" class="sc-chip-neutral">{{ t('devices.revoked') }}</span>
              <span v-else-if="d.online" class="sc-chip-success">{{ t('devices.online') }}</span>
              <span v-else class="sc-chip-warning">{{ t('devices.offline') }}</span>
            </td>
            <td class="text-[12px] text-sc-n500">{{ d.last_seen_at ? new Date(d.last_seen_at).toLocaleString(dateLocale, { timeZone: 'Asia/Kuala_Lumpur' }) : t('devices.never') }}</td>
            <td class="text-[12px] text-sc-n500">{{ d.firmware || '—' }}</td>
            <td class="text-right whitespace-nowrap">
              <button class="sc-btn-ghost h-8" @click="regenerate(d)">{{ t('devices.newKey') }}</button>
              <button class="sc-btn-ghost h-8" @click="toggle(d)">{{ d.is_active ? t('devices.revoke') : t('devices.reEnable') }}</button>
            </td>
          </tr>
          <tr v-if="!devices?.length"><td colspan="6" class="text-center py-10 text-sc-n500">{{ t('devices.noDevices') }}</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
