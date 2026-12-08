<script setup>
const { t } = useLang()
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

// A card tapped on a reader elsewhere (the ESP32, the check-in tablet) arrives by polling
// the server. One tapped on this tablet's own reader comes straight here while waiting.
const { listenForCards } = useCardReader()
let stopListening = null

function stopPolling() {
  if (poller) clearInterval(poller); poller = null
  stopListening?.(); stopListening = null
}
onUnmounted(stopPolling)

async function offer(uid) {
  if (state.value !== 'waiting') return
  try {
    const r = await $fetch('/api/admin/nfc/offer', { method: 'POST', body: { uid } })
    if (r.status === 'found') { stopPolling(); foundUid.value = r.uid; state.value = 'found' }
    else if (r.status === 'conflict') { stopPolling(); conflictInfo.value = r.owner; foundUid.value = r.uid; state.value = 'conflict' }
    else if (r.status === 'expired') { stopPolling(); state.value = 'idle'; err.value = t('nfc.timedOut') }
  } catch (e) { err.value = e?.data?.message || t('nfc.couldNotAssign') }
}

async function start() {
  err.value = ''; state.value = 'waiting'; foundUid.value = ''; conflictInfo.value = null
  try {
    await $fetch('/api/admin/nfc/start', { method: 'POST', body: { targetType: props.targetType, targetId: props.targetId } })
    stopAt = Date.now() + 60000
    poller = setInterval(poll, 1500)
    stopListening = listenForCards(offer)
    poll()
  } catch (e) { err.value = e?.data?.message || t('nfc.couldNotStart'); state.value = 'idle' }
}

async function poll() {
  if (Date.now() > stopAt) { stopPolling(); state.value = 'idle'; err.value = t('nfc.timedOut'); return }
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
  } catch (e) { err.value = e?.data?.message || t('nfc.couldNotAssign') }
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
  } catch (e) { err.value = e?.data?.message || t('nfc.couldNotAssign') }
}

async function remove() {
  if (!confirm) return
  if (!window.confirm(t('nfc.removeConfirm'))) return
  await $fetch('/api/admin/nfc/remove', { method: 'POST', body: { targetType: props.targetType, targetId: props.targetId } })
  emit('changed')
}
</script>

<template>
  <div class="border border-sc-n200 rounded-md p-3 space-y-2">
    <div class="flex items-center justify-between">
      <span class="text-[13px] font-medium text-sc-n900">{{ t('cp.nfcCard') }}</span>
      <span v-if="hasCard" class="sc-chip-success">{{ t('cp.assigned') }}</span>
      <span v-else class="sc-chip-neutral">{{ t('common.none') }}</span>
    </div>

    <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>

    <template v-if="state === 'idle'">
      <div class="flex gap-2">
        <button class="sc-btn-secondary h-9 flex-1" @click="start">{{ t('nfc.tapToAssign') }}</button>
        <button v-if="hasCard" class="sc-btn-ghost h-9" @click="remove">{{ t('common.remove') }}</button>
      </div>
      <div class="flex gap-2">
        <input v-model="manualUid" class="sc-input h-9" :placeholder="t('nfc.typeUid')" />
        <button class="sc-btn-secondary h-9" :disabled="!manualUid.trim()" @click="setManual">
          Set
        </button>
      </div>
    </template>

    <template v-else-if="state === 'waiting'">
      <div class="bg-sc-honey-100 rounded-md p-3 text-center">
        <div class="text-[13px] text-sc-warning-700 font-medium">{{ t('nfc.waiting') }}</div>
        <p class="sc-hint mt-1">{{ t('nfc.waitingHint') }}</p>
      </div>
      <button class="sc-btn-secondary w-full h-9" @click="cancel">{{ t('common.cancel') }}</button>
    </template>

    <template v-else-if="state === 'found'">
      <div class="bg-[#E8F5EF] rounded-md p-3 text-center">
        <div class="text-[13px] text-sc-success-700 font-medium">{{ t('nfc.detected', { uid: foundUid }) }}</div>
      </div>
      <div class="flex gap-2">
        <button class="sc-btn-secondary h-9 flex-1" @click="cancel">{{ t('common.cancel') }}</button>
        <button class="sc-btn-primary h-9 flex-1" @click="confirm(foundUid)">{{ t('nfc.assignThis') }}</button>
      </div>
    </template>

    <template v-else-if="state === 'conflict'">
      <div class="bg-[#FCEAE7] rounded-md p-3 text-center">
        <div class="text-[13px] text-sc-danger-700 font-medium">
          {{ t('nfc.conflict', { label: conflictInfo?.label, type: conflictInfo?.type }) }}
        </div>
      </div>
      <button class="sc-btn-secondary w-full h-9" @click="cancel">{{ t('common.close') }}</button>
    </template>
  </div>
</template>
