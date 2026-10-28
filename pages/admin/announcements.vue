<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ title: 'nav.newsletter' })
const { data: news, refresh } = await useFetch('/api/announcements')
const { data: rooms } = await useFetch('/api/admin/classes')
const { centres, multi: multiBranch } = await useCentres()
const { user } = useAuth()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
const isSuper = computed(() => user.value?.role === 'SUPER_ADMIN')
const show = ref(false); const busy = ref(false); const ok = ref(''); const err = ref('')
const rejecting = ref(null); const reason = ref('')
const editing = ref(null); const editTitle = ref(''); const editBody = ref('')
function startEdit(a) { editing.value = a.id; editTitle.value = a.title; editBody.value = a.body }
function cancelEdit() { editing.value = null }
// What waits for this admin is what they may approve; a newsletter that also reaches
// another branch waits for a super admin and is listed with the rest.
const pending = computed(() => (news.value || []).filter(a => a.status === 'PENDING' && a.can_approve))
const rest = computed(() => (news.value || []).filter(a => !(a.status === 'PENDING' && a.can_approve)))

async function review(a, approve) {
  busy.value = true
  try {
    const payload = { id: a.id, approve, reason: reason.value }
    if (approve && editing.value === a.id) { payload.title = editTitle.value; payload.body = editBody.value }
    const r = await $fetch('/api/admin/announcement-review', { method: 'POST', body: payload })
    ok.value = approve ? t('newsletter.publishedCount', { n: r.notified }) : t('newsletter.sentBackDone')
    rejecting.value = null; reason.value = ''; editing.value = null
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('newsletter.couldNotReview') }
  finally { busy.value = false }
}

/**
 * Branch targeting. A super admin picks the whole group or any selection of branches; an
 * admin leaves it blank and the server reaches for their own — the picker only appears at
 * all once there is more than one branch to choose between.
 */
const f = reactive({ title: '', body: '', audience: 'ALL', classroomId: '', tone: 'INFO', isBanner: false, pinned: false })
const groupWide = ref(false)
const targetCentres = ref([])
// The classroom picker follows the branches chosen; a room at a branch no longer chosen goes.
watch([targetCentres, groupWide], () => {
  const ids = groupWide.value ? [] : targetCentres.value
  if (ids.length && f.classroomId && !(rooms.value || []).some((r) => r.id === Number(f.classroomId) && ids.includes(r.centre_id))) f.classroomId = ''
}, { deep: true })

async function save() {
  ok.value = ''; err.value = ''; busy.value = true
  try {
    const r = await $fetch('/api/announcements', {
      method: 'POST',
      body: { ...f, groupWide: isSuper.value && groupWide.value, centreIds: targetCentres.value },
    })
    ok.value = r.status === 'PENDING' ? t('newsletter.submitted') : t('newsletter.publishedCount', { n: r.notified })
    Object.assign(f, { title: '', body: '', isBanner: false, pinned: false })
    groupWide.value = false; targetCentres.value = []
    show.value = false; await refresh()
  } catch (e) { err.value = e?.data?.message || t('newsletter.couldNotPublish') }
  finally { busy.value = false }
}
const tone = { CELEBRATION: 'bg-sc-honey-100 border-sc-honey', IMPORTANT: 'bg-sc-orange-50 border-sc-orange', INFO: 'bg-white border-sc-n200' }
async function removeAnnouncement(a) {
  if (!confirm(t('newsletter.deleteConfirm', { title: a.title }))) return
  await $fetch('/api/admin/announcements/delete', { method: 'POST', body: { id: a.id } })
  await refresh()
}
/** How a sent newsletter's targeting reads back, for the list below the form. */
function targetLabel(a) {
  if (a.group_wide) return t('newsletter.groupWideChip')
  if (a.classroom) return a.classroom
  return (a.centres || []).join(', ') || t('newsletter.everyone')
}
</script>
<template>
  <div class="space-y-4 max-w-4xl">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('newsletter.title') }}</h1>
      <span v-if="pending.length && isAdmin" class="sc-chip-warning">{{ t('newsletter.waitingForYou', { n: pending.length }) }}</span>
      <button class="sc-btn-primary ml-auto" @click="show = !show">{{ show ? t('common.close') : '✎ ' + t('newsletter.write') }}</button>
    </div>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <p v-if="!isAdmin" class="sc-card border-sc-info bg-[#E7F1F4] text-sc-info-700 p-3">
      ℹ {{ t('newsletter.teacherNotice') }}
    </p>

    <!-- admin approval queue -->
    <section v-if="isAdmin && pending.length" class="sc-card">
      <header class="px-4 py-3 border-b border-sc-n200"><h2 class="font-semibold">{{ t('newsletter.waitingApproval') }}</h2></header>
      <article v-for="a in pending" :key="a.id" class="p-4 border-b border-sc-n200 last:border-0">
        <div class="flex items-center gap-2 flex-wrap mb-1">
          <span class="sc-chip-warning">{{ t('newsletter.pending') }}</span>
          <template v-if="editing === a.id">
            <input v-model="editTitle" class="sc-input flex-1 min-w-[200px] h-9 font-semibold" />
          </template>
          <h3 v-else class="font-semibold text-sc-n900">{{ a.title }}</h3>
          <span class="sc-chip-honey">{{ targetLabel(a) }}</span>
          <span class="text-[12px] text-sc-n500 ml-auto">{{ t('newsletter.by') }} {{ a.author }} · {{ new Date(a.created_at).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
        </div>
        <textarea v-if="editing === a.id" v-model="editBody" rows="4" class="sc-input h-auto py-2 text-[13px] mt-1" />
        <p v-else class="text-[13px] text-sc-n700 whitespace-pre-line">{{ a.body }}</p>
        <div v-if="rejecting === a.id" class="mt-3 flex gap-2 flex-wrap">
          <input v-model="reason" class="sc-input flex-1 min-w-[220px] h-9" :placeholder="t('newsletter.whatChange')" />
          <button class="sc-btn-secondary h-9" @click="rejecting = null">{{ t('common.cancel') }}</button>
          <button class="sc-btn-danger h-9" :disabled="!reason.trim()" @click="review(a, false)">{{ t('newsletter.sendBack') }}</button>
        </div>
        <div v-else class="flex gap-2 mt-3">
          <button class="sc-btn-secondary h-9" @click="rejecting = a.id">{{ t('newsletter.sendBack') }}</button>
          <button v-if="editing !== a.id" class="sc-btn-secondary h-9" @click="startEdit(a)">{{ t('newsletter.edit') }}</button>
          <button v-if="editing === a.id" class="sc-btn-secondary h-9" @click="cancelEdit">{{ t('common.cancel') }}</button>
          <button class="sc-btn-primary h-9" :disabled="busy" @click="review(a, true)">{{ editing === a.id ? t('newsletter.savePublish') : t('newsletter.approvePublish') }}</button>
        </div>
      </article>
    </section>

    <section v-if="show" class="sc-card p-5 space-y-3">
      <div><label class="sc-label" for="t">{{ t('newsletter.titleLabel') }}</label><input id="t" v-model="f.title" class="sc-input" :placeholder="t('newsletter.titlePlaceholder')" /></div>
      <div><label class="sc-label" for="b">{{ t('newsletter.message') }}</label><textarea id="b" v-model="f.body" rows="4" class="sc-input h-auto py-2" /></div>
      <div class="grid sm:grid-cols-3 gap-3">
        <div>
          <label class="sc-label" for="au">{{ t('newsletter.whoSees') }}</label>
          <select id="au" v-model="f.audience" class="sc-input"><option value="ALL">{{ t('newsletter.audienceAll') }}</option><option value="CLASSROOM">{{ t('newsletter.audienceClassroom') }}</option></select>
        </div>
        <div v-if="f.audience==='CLASSROOM'">
          <label class="sc-label" for="cl">{{ t('common.classroom') }}</label>
          <select id="cl" v-model="f.classroomId" class="sc-input">
            <option value="">{{ t('common.chooseOne') }}</option><ClassOptions :rooms="rooms" :centre-ids="groupWide ? [] : targetCentres" />
          </select>
        </div>
        <div>
          <label class="sc-label" for="to">{{ t('newsletter.tone') }}</label>
          <select id="to" v-model="f.tone" class="sc-input"><option value="INFO">{{ t('newsletter.toneInfo') }}</option><option value="IMPORTANT">{{ t('newsletter.toneImportant') }}</option><option value="CELEBRATION">{{ t('newsletter.toneCelebration') }}</option></select>
        </div>
      </div>

      <!-- Branch targeting — only worth asking once there is more than one branch -->
      <div v-if="multiBranch" class="border-t border-sc-n200 pt-3">
        <span class="sc-label">{{ t('newsletter.whichBranches') }}</span>
        <label v-if="isSuper" class="flex items-start gap-2 text-[13px] mt-1 mb-2 cursor-pointer">
          <input type="checkbox" v-model="groupWide" class="mt-0.5" />
          <span><strong>{{ t('newsletter.wholeGroup') }}</strong> — <span class="text-sc-n500">{{ t('newsletter.wholeGroupHint') }}</span></span>
        </label>
        <div v-if="!groupWide" class="flex flex-wrap gap-2">
          <label v-for="c in centres" :key="c.id"
                 class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
                 :class="targetCentres.includes(c.id) ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
            <input type="checkbox" :value="c.id" v-model="targetCentres" class="hidden" />{{ c.name }}
          </label>
        </div>
        <p v-if="isSuper && !groupWide && !targetCentres.length" class="sc-hint mt-1 text-sc-warning-700">{{ t('newsletter.needBranches') }}</p>
      </div>

      <div class="flex gap-4 text-[13px]">
        <label class="flex items-center gap-2"><input type="checkbox" v-model="f.isBanner" /> {{ t('newsletter.asBanner') }}</label>
        <label class="flex items-center gap-2"><input type="checkbox" v-model="f.pinned" /> {{ t('newsletter.pinTop') }}</label>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.title || !f.body || (isSuper && multiBranch && !groupWide && !targetCentres.length)" @click="save">
        {{ busy ? t('common.saving') : isAdmin ? t('newsletter.publishNotify') : t('newsletter.sendForApproval') }}
      </button>
    </section>

    <article v-for="a in rest" :key="a.id" class="sc-card p-4 border" :class="tone[a.tone]">
      <div class="flex items-center gap-2 flex-wrap">
        <span v-if="a.status==='REJECTED'" class="sc-chip-danger">{{ t('newsletter.sentBackChip') }}</span>
        <h2 class="font-semibold text-sc-n900">{{ a.title }}</h2>
        <span v-if="a.pinned" class="sc-chip-neutral">{{ t('newsletter.pinnedChip') }}</span>
        <span v-if="a.is_banner" class="sc-chip-warning">{{ t('newsletter.bannerChip') }}</span>
        <span class="sc-chip-honey">{{ targetLabel(a) }}</span>
        <span class="text-[12px] text-sc-n500 ml-auto">{{ new Date(a.created_at).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
        <button v-if="isAdmin" class="sc-btn-ghost h-7 w-7 px-0 text-sc-danger-700" :title="t('common.delete')" @click="removeAnnouncement(a)">✕</button>
      </div>
      <p class="text-[13px] text-sc-n700 mt-1 whitespace-pre-line">{{ a.body }}</p>
      <p v-if="a.rejection_reason" class="text-[13px] text-sc-danger-700 bg-[#FCEAE7] rounded-md p-2 mt-2">
        <strong>{{ t('newsletter.sentBackLabel') }}</strong> {{ a.rejection_reason }}
      </p>
      <p class="text-[11px] text-sc-n500 mt-1">{{ t('newsletter.by') }} {{ a.author }}</p>
    </article>
  </div>
</template>
