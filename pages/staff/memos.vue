<script setup>
definePageMeta({ title: 'Parent notes' })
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
const chip = { EARLY_PICKUP: 'sc-chip-danger', MEDICATION: 'sc-chip-danger', ABSENCE: 'sc-chip-neutral' }
</script>
<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">Notes from parents</h1>
      <select v-model="status" class="sc-input w-44 ml-auto">
        <option value="">All</option><option value="NEW">Not yet seen</option>
        <option value="ACKNOWLEDGED">Acknowledged</option><option value="DONE">Done</option>
      </select>
    </div>
    <p class="sc-hint">Parents send these at drop-off. Acknowledging one tells the parent it has been read.</p>

    <ul class="space-y-3">
      <li v-for="m in memos" :key="m.id" class="sc-card p-4"
          :class="m.status==='NEW' && 'border-l-4 border-l-sc-orange'">
        <div class="flex items-center gap-2 flex-wrap mb-1.5">
          <span :class="chip[m.type] || 'sc-chip-info'">{{ m.type.replace('_',' ').toLowerCase() }}</span>
          <strong class="text-sc-n900">{{ m.child }}</strong>
          <span class="sc-chip-honey">{{ m.classroom }}</span>
          <span class="text-[12px] text-sc-n500">for {{ new Date(m.for_date).toLocaleDateString('en-GB') }}</span>
          <span v-if="m.pickup_time" class="sc-chip-warning tnum">pick-up {{ m.pickup_time }}</span>
          <span class="ml-auto" :class="m.status==='NEW' ? 'sc-chip-warning' : 'sc-chip-success'">{{ m.status.toLowerCase() }}</span>
        </div>
        <p class="text-sc-n700">{{ m.body }}</p>
        <p v-if="m.pickup_by" class="text-[13px] text-sc-warning-700 mt-1">Collected by: {{ m.pickup_by }}</p>
        <p class="text-[12px] text-sc-n500 mt-1">From {{ m.parent }} · {{ new Date(m.created_at).toLocaleString('en-GB') }}</p>

        <p v-if="m.staff_reply" class="text-[13px] bg-sc-n50 rounded-md p-2 mt-2"><strong>Reply sent:</strong> {{ m.staff_reply }}</p>

        <div v-if="m.status !== 'DONE'" class="flex gap-2 mt-3 flex-wrap">
          <input v-model="reply[m.id]" class="sc-input flex-1 min-w-[200px] h-9" placeholder="Reply to the parent (optional)" />
          <button class="sc-btn-secondary h-9" :disabled="busy===m.id" @click="ack(m)">Acknowledge</button>
          <button class="sc-btn-primary h-9" :disabled="busy===m.id" @click="ack(m, true)">Mark done</button>
        </div>
      </li>
      <li v-if="!memos?.length" class="sc-card p-10 text-center text-sc-n500">No notes.</li>
    </ul>
  </div>
</template>
