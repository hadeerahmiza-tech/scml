<script setup>
definePageMeta({ title: 'Devices' })
const { data: devices, refresh } = await useFetch('/api/admin/devices')
const show = ref(false); const busy = ref(false); const err = ref('')
const f = reactive({ name: '', location: '' })
const newKey = ref(null)   // { id, key } — shown once

async function create() {
  err.value = ''; busy.value = true
  try {
    const r = await $fetch('/api/admin/devices', { method: 'POST', body: { ...f } })
    newKey.value = { name: f.name, key: r.key }
    f.name = ''; f.location = ''; show.value = false
    await refresh()
  } catch (e) { err.value = e?.data?.message || 'Could not register the device.' }
  finally { busy.value = false }
}
async function regenerate(d) {
  if (!confirm(`Generate a new key for "${d.name}"? The device will need reflashing with the new key.`)) return
  const r = await $fetch('/api/admin/devices/regenerate', { method: 'POST', body: { id: d.id } })
  newKey.value = { name: d.name, key: r.key }
  await refresh()
}
async function toggle(d) {
  const verb = d.is_active ? 'revoke' : 're-enable'
  if (!confirm(`${verb === 'revoke' ? 'Revoke' : 'Re-enable'} "${d.name}"?`)) return
  await $fetch('/api/admin/devices/toggle', { method: 'POST', body: { id: d.id, active: !d.is_active } })
  await refresh()
}
</script>

<template>
  <div class="space-y-4 max-w-3xl">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">Devices</h1>
      <span class="sc-chip-neutral">{{ devices?.length || 0 }}</span>
      <button class="sc-btn-primary ml-auto" @click="show = !show">{{ show ? 'Close' : '+ Register a device' }}</button>
    </div>
    <p class="sc-hint">Each NFC reader at the door needs its own key. Point its firmware at <code>/api/device/scan</code>, <code>/api/device/temperature</code> and <code>/api/device/heartbeat</code>, with the key in an <code>X-Device-Key</code> header.</p>

    <div v-if="newKey" class="sc-card p-4 border-sc-warning-700 bg-sc-honey-100">
      <h2 class="font-semibold text-sc-warning-700 mb-1">Key for "{{ newKey.name }}" — shown once</h2>
      <p class="sc-hint mb-2">Copy this into the device's firmware now. It cannot be shown again — if it's lost, regenerate a new one.</p>
      <code class="block bg-white rounded-md p-2 text-[13px] break-all select-all">{{ newKey.key }}</code>
      <button class="sc-btn-secondary h-8 mt-2" @click="newKey = null">Done, I've copied it</button>
    </div>

    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section v-if="show" class="sc-card p-4 space-y-3">
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="dn">Name</label><input id="dn" v-model="f.name" class="sc-input" placeholder="e.g. Pintu Depan" /></div>
        <div><label class="sc-label" for="dl">Location</label><input id="dl" v-model="f.location" class="sc-input" placeholder="e.g. Main entrance" /></div>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.name.trim()" @click="create">Register and generate a key</button>
    </section>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>Name</th><th>Location</th><th>Status</th><th>Last seen</th><th>Firmware</th><th></th></tr></thead>
        <tbody>
          <tr v-for="d in devices" :key="d.id">
            <td class="font-medium text-sc-n900">{{ d.name }}</td>
            <td class="text-sc-n500">{{ d.location || '—' }}</td>
            <td>
              <span v-if="!d.is_active" class="sc-chip-neutral">revoked</span>
              <span v-else-if="d.online" class="sc-chip-success">online</span>
              <span v-else class="sc-chip-warning">offline</span>
            </td>
            <td class="text-[12px] text-sc-n500">{{ d.last_seen_at ? new Date(d.last_seen_at).toLocaleString('en-GB', { timeZone: 'Asia/Kuala_Lumpur' }) : 'never' }}</td>
            <td class="text-[12px] text-sc-n500">{{ d.firmware || '—' }}</td>
            <td class="text-right whitespace-nowrap">
              <button class="sc-btn-ghost h-8" @click="regenerate(d)">New key</button>
              <button class="sc-btn-ghost h-8" @click="toggle(d)">{{ d.is_active ? 'Revoke' : 'Re-enable' }}</button>
            </td>
          </tr>
          <tr v-if="!devices?.length"><td colspan="6" class="text-center py-10 text-sc-n500">No devices registered yet.</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
