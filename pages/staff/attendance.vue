<script setup>
definePageMeta({ title: 'nav.attendance' })
const { data: rooms } = await useFetch('/api/staff/classrooms')
const { user } = useAuth()
const { t: tt, dateLocale } = useLang()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
const room = ref('')
const { data: board, refresh } = await useFetch('/api/staff/board', {
  query: computed(() => ({ classroomId: room.value || undefined })),
})
const edit = ref(null); const newTime = ref(''); const reason = ref(''); const err = ref('')
const { data: reentry } = await useFetch('/api/staff/reentry-policy', { default: () => ({ enabled: false, reasons: [] }) })
const back = ref(null); const backErr = ref(''); const backOk = ref('')
function backDone(r) {
  backOk.value = tt('reentry.backIn', { name: back.value.nickname, reason: reentryReasonLabel(tt, r.reason, r.reason_note) })
  back.value = null; refresh()
  setTimeout(() => (backOk.value = ''), 4000)
}

const stateChip = { NOT_IN: 'sc-chip-neutral', NEED_TEMP: 'sc-chip-warning', IN: 'sc-chip-success', OUT: 'sc-chip-info', ABSENT: 'sc-chip-neutral' }
const stateWord = computed(() => ({ NOT_IN: tt('attendance.notIn'), NEED_TEMP: tt('attendance.needTemp'), IN: tt('attendance.in'), OUT: tt('attendance.out'), ABSENT: tt('attendance.absent') }))
const t = (d) => d ? new Date(d).toLocaleTimeString(dateLocale.value, { hour: '2-digit', minute: '2-digit', timeZone:'Asia/Kuala_Lumpur' }) : '—'

function openEdit(c) {
  edit.value = c; err.value = ''; reason.value = ''
  newTime.value = c.check_in_at ? new Date(c.check_in_at).toTimeString().slice(0,5) : ''
}
async function saveEdit() {
  err.value = ''
  try {
    const [h, m] = newTime.value.split(':')
    const d = new Date(edit.value.check_in_at || Date.now())
    d.setHours(+h, +m, 0, 0)
    await $fetch('/api/staff/edit-time', {
      method: 'POST',
      body: { attendanceId: edit.value.attendance_id, checkInAt: d.toISOString(), reason: reason.value },
    })
    edit.value = null; await refresh()
  } catch (e) { err.value = e?.data?.message || tt('att.couldNotSave') }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3 flex-wrap">
      <h1 class="text-xl font-semibold">{{ tt('attendance.register') }}</h1>
      <span class="sc-chip-neutral">{{ new Date().toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
      <div class="ml-auto flex gap-2">
        <NuxtLink to="/kiosk" class="sc-btn-primary">{{ tt('account.openKiosk') }}</NuxtLink>
        <a v-if="isAdmin" href="/api/admin/export?report=attendance" class="sc-btn-secondary">↧ {{ tt('children.exportBtn') }}</a>
      </div>
    </div>

    <p v-if="backOk" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ backOk }}</p>

    <div class="sc-card p-3">
      <label class="sc-label" for="r">{{ tt('common.classroom') }}</label>
      <select id="r" v-model="room" class="sc-input max-w-xs">
        <option value="">{{ tt('common.allClassrooms') }}</option>
        <ClassOptions :rooms="rooms" />
      </select>
    </div>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead>
          <tr><th>{{ tt('common.child') }}</th><th>{{ tt('common.classroom') }}</th><th>{{ tt('common.status') }}</th><th>{{ tt('attendance.checkIn') }}</th><th>{{ tt('attendance.method') }}</th><th>{{ tt('attendance.temperature') }}</th><th>{{ tt('attendance.checkOut') }}</th><th>{{ tt('attendance.collectedBy') }}</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="c in board" :key="c.id">
            <td>
              <div class="font-medium text-sc-n900">{{ c.name }}</div>
              <span v-if="c.allergies" class="sc-chip-danger">⚠ {{ c.allergies }}</span>
            </td>
            <td><span class="sc-chip-honey">{{ c.classroom }}</span></td>
            <td><span :class="stateChip[c.state]">{{ stateWord[c.state] }}</span></td>
            <td class="tnum">
              {{ t(c.check_in_at) }}
              <span v-if="c.edited" class="sc-chip-warning ml-1" :title="tt('att.editedTitle')">{{ tt('att.edited') }}</span>
            </td>
            <td><span v-if="c.check_in_method" class="sc-chip-neutral">{{ c.check_in_method }}</span><span v-else>—</span></td>
            <td class="tnum">
              <span v-if="c.temperature" :class="c.is_fever ? 'sc-chip-danger' : ''">{{ c.temperature }}°C</span>
              <span v-else class="text-sc-n500">—</span>
            </td>
            <td class="tnum">
              {{ t(c.check_out_at) }}
              <!-- went out and came back earlier today -->
              <div v-for="(r, i) in c.reentries" :key="i" class="text-[11px] text-sc-n500 whitespace-nowrap">
                ↩ {{ tt('reentry.wentOut', { out: t(r.left_at), back: t(r.returned_at) }) }} · {{ reentryReasonLabel(tt, r.reason, r.reason_note) }}
              </div>
            </td>
            <td class="text-sc-n500">{{ c.picked_up_by || '—' }}</td>
            <td class="text-right whitespace-nowrap">
              <button v-if="c.state === 'OUT' && reentry?.enabled" class="sc-btn-ghost h-8" @click="back = c; backErr = ''">↩ {{ tt('reentry.letBackIn') }}</button>
              <button v-if="c.check_in_at" class="sc-btn-ghost h-8" @click="openEdit(c)">{{ tt('attendance.correctTime') }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="back" class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50" @click.self="back=null">
      <div class="sc-card sc-modal p-5 w-full max-w-md space-y-3">
        <h2 class="font-semibold">{{ back.name }}</h2>
        <p class="sc-hint">{{ tt(back.picked_up_by ? 'kiosk.checkedOutAtWith' : 'kiosk.checkedOutAt', { time: t(back.check_out_at), who: back.picked_up_by }) }}</p>
        <p v-if="backErr" class="text-[13px] text-sc-danger-700">⚠ {{ backErr }}</p>
        <ReentryForm :child="back" :reasons="reentry.reasons" @done="backDone" @error="(m) => (backErr = m)" />
        <button class="sc-btn-secondary w-full" @click="back=null">{{ tt('common.cancel') }}</button>
      </div>
    </div>

    <div v-if="edit" class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50" @click.self="edit=null">
      <div class="sc-card sc-modal p-5 w-full max-w-md space-y-3">
        <h2 class="font-semibold">{{ tt('attendance.correctTime') }} — {{ edit.name }}</h2>
        <p class="sc-hint">{{ tt('att.recordedAt', { time: t(edit.check_in_at) }) }}</p>
        <div>
          <label class="sc-label" for="nt">{{ tt('common.time') }}</label>
          <input id="nt" v-model="newTime" type="time" class="sc-input tnum" />
        </div>
        <div>
          <label class="sc-label" for="rw">{{ tt('common.reason') }}</label>
          <input id="rw" v-model="reason" class="sc-input" :placeholder="tt('att.reasonPlaceholder')" />
        </div>
        <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>
        <div class="flex gap-2 justify-end">
          <button class="sc-btn-secondary" @click="edit=null">{{ tt('common.cancel') }}</button>
          <button class="sc-btn-primary" :disabled="reason.trim().length<3" @click="saveEdit">{{ tt('common.save') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
