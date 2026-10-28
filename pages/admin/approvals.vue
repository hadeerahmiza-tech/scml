<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ title: 'nav.registrations' })
const { data: rows, refresh } = await useFetch('/api/admin/approvals')
const { data: rooms } = await useFetch('/api/admin/classes')
const pick = reactive({}); const busy = ref(null); const rejecting = ref(null); const reason = ref(''); const msg = ref('')

// The spec's age bands, so the obvious classroom is suggested rather than hunted for.
function bandFor(months) {
  if (months < 12) return 'BABY_1'
  if (months < 24) return 'BABY_2'
  if (months < 36) return 'TODDLER'
  if (months < 60) return 'PLAYSCHOOL'
  if (months < 84) return 'TADIKA'
  return 'TRANSIT'
}
// A child is placed only in a room at the branch they registered at.
const roomsFor = (c) => (rooms.value || []).filter(r => r.centre_id === c.centre_id)
const suggestion = (c) => roomsFor(c).find(r => r.program === bandFor(c.ageMonths) && r.enrolled < r.capacity)
              || roomsFor(c).find(r => r.program === bandFor(c.ageMonths))
watchEffect(() => { (rows.value || []).forEach(c => { if (!pick[c.id]) pick[c.id] = suggestion(c)?.id || '' }) })

const ageWord = (m) => m < 24 ? t('cp.ageMonthsShort', { n: m }) : t('cp.ageYearsMonths', { y: Math.floor(m / 12), m: m % 12 })

async function approve(c) {
  busy.value = c.id
  try {
    const r = await $fetch('/api/admin/approvals', { method:'POST', body:{ id:c.id, approve:true, classroomId: pick[c.id] } })
    msg.value = t('appr.enrolled', { name: c.full_name, room: r.classroom })
    await refresh()
  } catch(e){ msg.value = e?.data?.message || t('appr.couldNotEnrol') }
  finally { busy.value = null }
}

// Requests for a child to move branch. Every admin sees those touching their branches;
// only a super admin decides them.
const { data: transfers, refresh: refreshTransfers } = await useFetch('/api/admin/transfers')
const tBusy = ref(null); const tRejecting = ref(null); const tNote = ref(''); const tErr = ref('')
async function decide(r, approve) {
  tErr.value = ''; tBusy.value = r.id
  try {
    await $fetch('/api/admin/transfers/decide', { method: 'POST', body: { id: r.id, approve, note: tNote.value } })
    msg.value = approve ? t('student.approvedMsg', { name: r.child.full_name, branch: r.to }) : t('student.rejectedMsg', { name: r.child.full_name })
    tRejecting.value = null; tNote.value = ''
    await refreshTransfers()
  } catch (e) { tErr.value = e?.data?.message || t('cp.couldNotSave') }
  finally { tBusy.value = null }
}
const transferChip = { PENDING: 'sc-chip-warning', APPROVED: 'sc-chip-success', REJECTED: 'sc-chip-neutral' }

async function reject(c) {
  busy.value = c.id
  try {
    await $fetch('/api/admin/approvals', { method:'POST', body:{ id:c.id, approve:false, reason: reason.value } })
    msg.value = t('appr.declined')
    rejecting.value = null; reason.value = ''
    await refresh()
  } finally { busy.value = null }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('approvals.title') }}</h1>
      <span class="sc-chip-warning">{{ rows?.length || 0 }} {{ t('approvals.waiting') }}</span>
    </div>
    <p class="sc-hint">{{ t('approvals.sub') }}</p>
    <p v-if="msg" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ msg }}</p>

    <article v-for="c in rows" :key="c.id" class="sc-card p-4">
      <div class="flex items-start gap-3 flex-wrap">
        <div class="w-11 h-11 sc-hex grid place-items-center text-[12px] font-bold text-sc-warning-700 shrink-0">
          {{ (c.nickname || c.full_name).slice(0,2).toUpperCase() }}
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="font-semibold text-sc-n900">{{ c.full_name }}</h2>
            <span class="sc-chip-info">{{ t('approvals.registeredByParent') }}</span>
            <span v-if="c.allergies" class="sc-chip-danger">⚠ {{ c.allergies }}</span>
          </div>
          <div class="text-[13px] text-sc-n500">
            {{ t('appr.ageBorn', { age: ageWord(c.ageMonths), date: new Date(c.dob).toLocaleDateString(dateLocale, { timeZone: 'Asia/Kuala_Lumpur' }) }) }} ·
            {{ t(c.gender === 'MALE' ? 'cp.male' : 'cp.female') }} · {{ t('student.id') }} {{ c.student_id }}
          </div>
          <div class="text-[13px] text-sc-n700 mt-1">
            {{ t('approvals.submittedBy') }} <strong>{{ c.submitted_by?.full_name }}</strong> ({{ c.submitted_by?.email }})
          </div>
          <div v-if="c.medical_notes || c.dietary_notes" class="text-[13px] text-sc-n700 mt-1">
            <span v-if="c.medical_notes">{{ t('approvals.medical') }}: {{ c.medical_notes }}. </span>
            <span v-if="c.dietary_notes">{{ t('approvals.diet') }}: {{ c.dietary_notes }}.</span>
          </div>
          <ul class="flex flex-wrap gap-2 mt-2">
            <li v-for="(g,i) in c.guardians" :key="i" class="sc-chip-neutral">
              {{ g.name }} · {{ g.relationship.toLowerCase() }}{{ g.emergency ? ' (emergency)' : '' }} · {{ g.phone }}
            </li>
          </ul>
        </div>
      </div>

      <div v-if="rejecting === c.id" class="flex gap-2 mt-3 flex-wrap">
        <input v-model="reason" class="sc-input flex-1 min-w-[220px] h-9" :placeholder="t('approvals.declineReason')" />
        <button class="sc-btn-secondary h-9" @click="rejecting = null">{{ t('common.cancel') }}</button>
        <button class="sc-btn-danger h-9" :disabled="!reason.trim()" @click="reject(c)">{{ t('approvals.decline') }}</button>
      </div>
      <div v-else class="flex gap-2 mt-3 flex-wrap items-end">
        <div class="min-w-[220px]">
          <label class="sc-label" :for="`r${c.id}`">{{ t('approvals.placeInto') }}</label>
          <select :id="`r${c.id}`" v-model="pick[c.id]" class="sc-input">
            <option value="">{{ t('common.chooseOne') }}</option>
            <option v-for="r in roomsFor(c)" :key="r.id" :value="r.id">
              {{ r.name }} — {{ t('program.' + r.program) }} ({{ r.enrolled }}/{{ r.capacity }}){{ r.enrolled >= r.capacity ? ' — ' + t('approvals.full') : '' }}
            </option>
          </select>
          <p v-if="suggestion(c)" class="sc-hint mt-1">
            {{ t('approvals.suggested') }}: <strong>{{ suggestion(c).name }}</strong>
          </p>
        </div>
        <button class="sc-btn-secondary h-10" @click="rejecting = c.id">{{ t('approvals.decline') }}</button>
        <button class="sc-btn-primary h-10" :disabled="busy===c.id || !pick[c.id]" @click="approve(c)">
          {{ t('approvals.enrol') }}
        </button>
      </div>
    </article>

    <div v-if="!rows?.length" class="sc-card p-10 text-center text-sc-n500">
      {{ t('approvals.none') }}
    </div>

    <section v-if="transfers?.pending?.length || transfers?.decided?.length" class="space-y-3 pt-2">
      <h2 class="text-lg font-semibold">{{ t('student.transfersTitle') }}</h2>
      <p class="sc-hint">{{ t('student.transfersHint') }}</p>
      <p v-if="tErr" class="sc-chip-danger">{{ tErr }}</p>
      <article v-for="r in transfers.pending" :key="r.id" class="sc-card p-4 space-y-2">
        <div class="flex items-center gap-2 flex-wrap">
          <strong class="text-sc-n900">{{ r.child.full_name }}</strong>
          <span class="sc-chip-neutral tnum">{{ t('student.id') }} {{ r.child.student_id }}</span>
          <span :class="transferChip[r.status]">{{ t('transferStatus.' + r.status) }}</span>
        </div>
        <p class="text-[13px] text-sc-n700">{{ r.from }} → <strong>{{ r.to }}</strong> · {{ r.classroom }}</p>
        <p class="text-[12px] text-sc-n500">
          {{ r.requested_by ? t('student.requestedBy', { name: r.requested_by }) : '' }} · {{ new Date(r.created_at).toLocaleDateString(dateLocale, { timeZone: 'Asia/Kuala_Lumpur' }) }}
        </p>
        <p v-if="r.note" class="text-[13px] italic text-sc-n700">“{{ r.note }}”</p>
        <template v-if="transfers.can_decide">
          <div v-if="tRejecting === r.id" class="flex gap-2 flex-wrap items-end">
            <div class="flex-1 min-w-[220px]">
              <label class="sc-label" :for="`tr${r.id}`">{{ t('student.rejectReason') }}</label>
              <input :id="`tr${r.id}`" v-model="tNote" class="sc-input" />
            </div>
            <button class="sc-btn-secondary h-10" @click="tRejecting = null; tNote = ''">{{ t('common.cancel') }}</button>
            <button class="sc-btn-danger h-10" :disabled="tBusy === r.id || !tNote.trim()" @click="decide(r, false)">{{ t('student.reject') }}</button>
          </div>
          <div v-else class="flex gap-2 justify-end">
            <button class="sc-btn-secondary h-10" @click="tRejecting = r.id; tNote = ''">{{ t('student.reject') }}</button>
            <button class="sc-btn-primary h-10" :disabled="tBusy === r.id" @click="decide(r, true)">{{ t('student.approve') }}</button>
          </div>
        </template>
        <p v-else class="sc-hint">{{ t('student.waitingSuper') }}</p>
      </article>
      <details v-if="transfers.decided.length" class="sc-card p-3">
        <summary class="cursor-pointer text-[13px] text-sc-n700">{{ t('student.recent') }} ({{ transfers.decided.length }})</summary>
        <ul class="mt-2 space-y-1 text-[13px]">
          <li v-for="r in transfers.decided" :key="r.id" class="flex gap-2 flex-wrap items-center">
            <span :class="transferChip[r.status]">{{ t('transferStatus.' + r.status) }}</span>
            <span>{{ r.child.full_name }} ({{ r.child.student_id }}) · {{ r.from }} → {{ r.to }}</span>
            <span v-if="r.decision_note" class="text-sc-n500 italic">— {{ r.decision_note }}</span>
          </li>
        </ul>
      </details>
    </section>
  </div>
</template>
