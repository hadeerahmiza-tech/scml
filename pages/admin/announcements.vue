<script setup>
definePageMeta({ title: 'Newsletter' })
const { data: news, refresh } = await useFetch('/api/announcements')
const { data: rooms } = await useFetch('/api/admin/classes')
const { user } = useAuth()
const isAdmin = computed(() => user.value?.role === 'ADMIN')
const show = ref(false); const busy = ref(false); const ok = ref(''); const err = ref('')
const rejecting = ref(null); const reason = ref('')
const pending = computed(() => (news.value || []).filter(a => a.status === 'PENDING'))
const rest = computed(() => (news.value || []).filter(a => a.status !== 'PENDING'))

async function review(a, approve) {
  busy.value = true
  try {
    const r = await $fetch('/api/admin/announcement-review', { method: 'POST', body: { id: a.id, approve, reason: reason.value } })
    ok.value = approve ? `Published. ${r.notified} families notified.` : 'Sent back to the teacher.'
    rejecting.value = null; reason.value = ''
    await refresh()
  } catch (e) { err.value = e?.data?.message || 'Could not review.' }
  finally { busy.value = false }
}
const f = reactive({ title:'', body:'', audience:'ALL', classroomId:'', tone:'INFO', isBanner:false, pinned:false })
async function save() {
  ok.value=''; err.value=''; busy.value=true
  try {
    const r = await $fetch('/api/announcements', { method:'POST', body:{...f} })
    ok.value = r.status === 'PENDING'
      ? 'Sent to an admin for approval. It goes out to families once they publish it.'
      : `Published. ${r.notified} parent(s) notified.`
    Object.assign(f, { title:'', body:'', isBanner:false, pinned:false })
    show.value = false; await refresh()
  } catch(e){ err.value = e?.data?.message || 'Could not publish.' }
  finally { busy.value=false }
}
const tone = { CELEBRATION:'bg-sc-honey-100 border-sc-honey', IMPORTANT:'bg-sc-orange-50 border-sc-orange', INFO:'bg-white border-sc-n200' }
async function removeAnnouncement(a) {
  if (!confirm(`Delete "${a.title}"?`)) return
  await $fetch('/api/admin/announcements/delete', { method: 'POST', body: { id: a.id } })
  await refresh()
}
</script>
<template>
  <div class="space-y-4 max-w-4xl">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">Newsletter</h1>
      <span v-if="pending.length && isAdmin" class="sc-chip-warning">{{ pending.length }} waiting for you</span>
      <button class="sc-btn-primary ml-auto" @click="show = !show">{{ show ? 'Close' : '✎ Write a newsletter' }}</button>
    </div>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <p v-if="!isAdmin" class="sc-card border-sc-info bg-[#E7F1F4] text-sc-info-700 p-3">
      ℹ Newsletters you write are sent to an admin first. They go out to families once an admin publishes them.
    </p>

    <!-- admin approval queue -->
    <section v-if="isAdmin && pending.length" class="sc-card">
      <header class="px-4 py-3 border-b border-sc-n200"><h2 class="font-semibold">Waiting for your approval</h2></header>
      <article v-for="a in pending" :key="a.id" class="p-4 border-b border-sc-n200 last:border-0">
        <div class="flex items-center gap-2 flex-wrap mb-1">
          <span class="sc-chip-warning">pending</span>
          <h3 class="font-semibold text-sc-n900">{{ a.title }}</h3>
          <span class="sc-chip-honey">{{ a.classroom || 'everyone' }}</span>
          <span class="text-[12px] text-sc-n500 ml-auto">by {{ a.author }} · {{ new Date(a.created_at).toLocaleDateString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
        </div>
        <p class="text-[13px] text-sc-n700 whitespace-pre-line">{{ a.body }}</p>
        <div v-if="rejecting === a.id" class="mt-3 flex gap-2 flex-wrap">
          <input v-model="reason" class="sc-input flex-1 min-w-[220px] h-9" placeholder="What should the teacher change?" />
          <button class="sc-btn-secondary h-9" @click="rejecting = null">Cancel</button>
          <button class="sc-btn-danger h-9" :disabled="!reason.trim()" @click="review(a, false)">Send back</button>
        </div>
        <div v-else class="flex gap-2 mt-3">
          <button class="sc-btn-secondary h-9" @click="rejecting = a.id">Send back</button>
          <button class="sc-btn-primary h-9" :disabled="busy" @click="review(a, true)">Approve and publish</button>
        </div>
      </article>
    </section>

    <section v-if="show" class="sc-card p-5 space-y-3">
      <div><label class="sc-label" for="t">Title</label><input id="t" v-model="f.title" class="sc-input" placeholder="e.g. Hari Keluarga — 10 October" /></div>
      <div><label class="sc-label" for="b">Message</label><textarea id="b" v-model="f.body" rows="4" class="sc-input h-auto py-2" /></div>
      <div class="grid sm:grid-cols-3 gap-3">
        <div>
          <label class="sc-label" for="au">Who sees it</label>
          <select id="au" v-model="f.audience" class="sc-input"><option value="ALL">Everyone</option><option value="CLASSROOM">One classroom</option></select>
        </div>
        <div v-if="f.audience==='CLASSROOM'">
          <label class="sc-label" for="cl">Classroom</label>
          <select id="cl" v-model="f.classroomId" class="sc-input">
            <option value="">Choose…</option><option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
          </select>
        </div>
        <div>
          <label class="sc-label" for="to">Tone</label>
          <select id="to" v-model="f.tone" class="sc-input"><option value="INFO">Information</option><option value="IMPORTANT">Important</option><option value="CELEBRATION">Celebration</option></select>
        </div>
      </div>
      <div class="flex gap-4 text-[13px]">
        <label class="flex items-center gap-2"><input type="checkbox" v-model="f.isBanner" /> Show as a banner on dashboards</label>
        <label class="flex items-center gap-2"><input type="checkbox" v-model="f.pinned" /> Pin to the top</label>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.title || !f.body" @click="save">
        {{ busy ? 'Saving…' : isAdmin ? 'Publish and notify parents' : 'Send to admin for approval' }}
      </button>
    </section>

    <article v-for="a in rest" :key="a.id" class="sc-card p-4 border" :class="tone[a.tone]">
      <div class="flex items-center gap-2 flex-wrap">
        <span v-if="a.status==='REJECTED'" class="sc-chip-danger">sent back</span>
        <h2 class="font-semibold text-sc-n900">{{ a.title }}</h2>
        <span v-if="a.pinned" class="sc-chip-neutral">pinned</span>
        <span v-if="a.is_banner" class="sc-chip-warning">banner</span>
        <span class="sc-chip-honey">{{ a.classroom || 'everyone' }}</span>
        <span class="text-[12px] text-sc-n500 ml-auto">{{ new Date(a.created_at).toLocaleDateString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
        <button v-if="isAdmin" class="sc-btn-ghost h-7 w-7 px-0 text-sc-danger-700" title="Delete" @click="removeAnnouncement(a)">✕</button>
      </div>
      <p class="text-[13px] text-sc-n700 mt-1 whitespace-pre-line">{{ a.body }}</p>
      <p v-if="a.rejection_reason" class="text-[13px] text-sc-danger-700 bg-[#FCEAE7] rounded-md p-2 mt-2">
        <strong>Sent back:</strong> {{ a.rejection_reason }}
      </p>
      <p class="text-[11px] text-sc-n500 mt-1">by {{ a.author }}</p>
    </article>
  </div>
</template>
