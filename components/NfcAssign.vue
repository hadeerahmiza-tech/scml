<script setup>
const props = defineProps({
  targetType: { type: String, required: true },   // 'CHILD' | 'STAFF'
  targetId: { type: Number, required: true },
  hasCard: { type: Boolean, default: false },
})
const emit = defineEmits(['changed'])

const state = ref('idle')   // idle | waiting | found | conflict | error
const foundUid = ref(''); const conflictInfo = ref(null)
const manualUid = ref(''); const err = ref('')
let poller = null; let stopAt = 0

function stopPolling() { if (poller) clearInterval(poller); poller = null }
onUnmounted(stopPolling)

async function start() {
  err.value = ''; state.value = 'waiting'; foundUid.value = ''; conflictInfo.value = null
  try {
    await $fetch('/api/admin/nfc/start', { method: 'POST', body: { targetType: props.targetType, targetId: props.targetId } })
    stopAt = Date.now() + 60000
    poller = setInterval(poll, 1500)
    poll()
  } catch (e) { err.value = e?.data?.message || 'Could not start.'; state.value = 'idle' }
}

async function poll() {
  if (Date.now() > stopAt) { stopPolling(); state.value = 'idle'; err.value = 'Timed out waiting for a tap. Try again.'; return }
  try {
    const r = await $fetch('/api/admin/nfc/poll')
    if (r.status === 'found') { stopPolling(); foundUid.value = r.uid; state.value = 'found' }
    else if (r.status === 'conflict') { stopPolling(); conflictInfo.value = r.owner; foundUid.value = r.uid; state.value = 'conflict' }
    else if (r.status === 'expired') { stopPolling(); state.value = 'idle' }
  } catch { /* keep polling through a transient error */ }
}

async function confirm(uid) {
  err.value = ''
  try {
    await $fetch('/api/admin/nfc/confirm', { method: 'POST', body: { uid } })
    state.value = 'idle'; manualUid.value = ''
    emit('changed')
  } catch (e) { err.value = e?.data?.message || 'Could not assign the card.' }
}

async function cancel() {
  stopPolling()
  await $fetch('/api/admin/nfc/cancel', { method: 'POST' }).catch(() => {})
  state.value = 'idle'; err.value = ''
}

async function setManual() {
  const uid = manualUid.value.trim().toUpperCase()
  if (!uid) return
  err.value = ''; stopPolling()
  try {
    await $fetch('/api/admin/nfc/start', { method: 'POST', body: { targetType: props.targetType, targetId: props.targetId } })
    await confirm(uid)
  } catch (e) { err.value = e?.data?.message || 'Could not assign the card.' }
}

async function remove() {
  if (!confirm) return
  if (!window.confirm('Remove this card? They will need a new one assigned to check in by tapping.')) return
  await $fetch('/api/admin/nfc/remove', { method: 'POST', body: { targetType: props.targetType, targetId: props.targetId } })
  emit('changed')
}
</script>

<template>
  <div class="border border-sc-n200 rounded-md p-3 space-y-2">
    <div class="flex items-center justify-between">
      <span class="text-[13px] font-medium text-sc-n900">NFC card</span>
      <span v-if="hasCard" class="sc-chip-success">assigned</span>
      <span v-else class="sc-chip-neutral">none</span>
    </div>

    <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>

    <template v-if="state === 'idle'">
      <div class="flex gap-2">
        <button class="sc-btn-secondary h-9 flex-1" @click="start">Tap to assign</button>
        <button v-if="hasCard" class="sc-btn-ghost h-9" @click="remove">Remove</button>
      </div>
      <div class="flex gap-2">
        <input v-model="manualUid" class="sc-input h-9" placeholder="Or type the card UID" />
        <button class="sc-btn-secondary h-9" :disabled="!manualUid.trim()" @click="setManual">
          Set
        </button>
      </div>
    </template>

    <template v-else-if="state === 'waiting'">
      <div class="bg-sc-honey-100 rounded-md p-3 text-center">
        <div class="text-[13px] text-sc-warning-700 font-medium">Waiting for a tap…</div>
        <p class="sc-hint mt-1">Tap the card on the reader now, or use the kiosk simulator's "Simulate NFC tap" with Unknown card.</p>
      </div>
      <button class="sc-btn-secondary w-full h-9" @click="cancel">Cancel</button>
    </template>

    <template v-else-if="state === 'found'">
      <div class="bg-[#E8F5EF] rounded-md p-3 text-center">
        <div class="text-[13px] text-sc-success-700 font-medium">Card detected: {{ foundUid }}</div>
      </div>
      <div class="flex gap-2">
        <button class="sc-btn-secondary h-9 flex-1" @click="cancel">Cancel</button>
        <button class="sc-btn-primary h-9 flex-1" @click="confirm(foundUid)">Assign this card</button>
      </div>
    </template>

    <template v-else-if="state === 'conflict'">
      <div class="bg-[#FCEAE7] rounded-md p-3 text-center">
        <div class="text-[13px] text-sc-danger-700 font-medium">
          That card already belongs to {{ conflictInfo?.label }} ({{ conflictInfo?.type }}).
        </div>
      </div>
      <button class="sc-btn-secondary w-full h-9" @click="cancel">Close</button>
    </template>
  </div>
</template>
