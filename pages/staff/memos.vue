<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ title: 'nav.parentNotes' })
const { user } = useAuth()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
const status = ref('')
const { data: memos, refresh } = await useFetch('/api/staff/memos', { query: { status } })
const reply = reactive({})
const busy = ref(null)
async function ack(m, done = false) {
  busy.value = m.id
  try {
    await $fetch('/api/staff/memo-ack', { method: 'POST', body: { id: m.id, reply: reply[m.id] || '', status: done ? 'DONE' : 'ACKNOWLEDGED' } })
    reply[m.id] = ''
    await refresh()
  } finally { busy.value = null }
}
async function del(m) {
  if (!confirm(t('smemo.deleteConfirm'))) return
  busy.value = m.id
  try {
    await $fetch('/api/admin/memos/delete', { method: 'POST', body: { id: m.id } })
    await refresh()
  } finally { busy.value = null }
}
const chip = { EARLY_PICKUP: 'sc-chip-danger', MEDICATION: 'sc-chip-danger', ABSENCE: 'sc-chip-neutral' }
</script>
<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('memos.title') }}</h1>
      <select v-model="status" class="sc-input w-44 ml-auto">
        <option value="">{{ t('common.all') }}</option><option value="NEW">{{ t('memos.notYetSeen') }}</option>
        <option value="ACKNOWLEDGED">{{ t('memos.acknowledged') }}</option><option value="DONE">{{ t('memos.done') }}</option>
      </select>
    </div>
    <p class="sc-hint">{{ t('memos.sub') }}</p>

    <ul class="space-y-3">
      <li v-for="m in memos" :key="m.id" class="sc-card p-4"
          :class="m.status==='NEW' && 'border-l-4 border-l-sc-orange'">
        <div class="flex items-center gap-2 flex-wrap mb-1.5">
          <span :class="chip[m.type] || 'sc-chip-info'">{{ t('memoType.' + m.type) }}</span>
          <strong class="text-sc-n900">{{ m.child }}</strong>
          <span class="sc-chip-honey">{{ m.classroom }}</span>
          <span class="text-[12px] text-sc-n500">{{ new Date(m.for_date).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
          <span v-if="m.pickup_time" class="sc-chip-warning tnum">{{ t('memos.pickupAt') }} {{ m.pickup_time }}</span>
          <span :class="[m.status==='NEW' ? 'sc-chip-warning' : 'sc-chip-success', !isAdmin && 'ml-auto']">{{ t('memoStatus.' + m.status) }}</span>
          <button v-if="isAdmin" class="ml-auto text-[12px] text-sc-danger-700" :disabled="busy===m.id" @click="del(m)">{{ t('greetings.delete') }}</button>
        </div>
        <p class="text-sc-n700">{{ m.body }}</p>
        <p v-if="m.pickup_by" class="text-[13px] text-sc-warning-700 mt-1">{{ t('memos.collectedBy') }}: {{ m.pickup_by }}</p>
        <p class="text-[12px] text-sc-n500 mt-1">{{ t('memos.from') }} {{ m.parent }} · {{ new Date(m.created_at).toLocaleString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</p>

        <p v-if="m.staff_reply" class="text-[13px] bg-sc-n50 rounded-md p-2 mt-2"><strong>{{ t('memos.replySent') }}</strong> {{ m.staff_reply }}</p>

        <div v-if="m.status !== 'DONE'" class="flex gap-2 mt-3 flex-wrap">
          <input v-model="reply[m.id]" class="sc-input flex-1 min-w-[200px] h-9" :placeholder="t('memos.replyPlaceholder')" />
          <button class="sc-btn-secondary h-9" :disabled="busy===m.id" @click="ack(m)">{{ t('memos.acknowledge') }}</button>
          <button class="sc-btn-primary h-9" :disabled="busy===m.id" @click="ack(m, true)">{{ t('memos.markDone') }}</button>
        </div>
      </li>
      <li v-if="!memos?.length" class="sc-card p-10 text-center text-sc-n500">{{ t('memos.noNotes') }}</li>
    </ul>
  </div>
</template>
