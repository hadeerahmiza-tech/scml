<script setup>
const { t } = useLang()
definePageMeta({ title: 'Incidents' })
const { user } = useAuth()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: children } = await useFetch('/api/staff/all-children')
const { data: incidents, refresh } = await useFetch('/api/staff/incidents')
function childrenForRoom(roomId) {
  if (!children.value) return []
  if (!roomId) return children.value
  const room = rooms.value?.find(r => String(r.id) === String(roomId))
  return room ? children.value.filter(c => c.classroom === room.name) : children.value
}
const show = ref(false); const busy = ref(false); const err = ref(''); const ok = ref('')

const f = reactive({
  type: 'BITE', severity: 'MINOR', happenedAt: new Date().toISOString().slice(0,16),
  location: '', description: '', action_taken: '', firstAid: false, classroomId: '',
  parties: [],
})
const types = ['BITE','FALL','SCRATCH','BUMP','ILLNESS','BEHAVIOUR','OTHER']
const typeLabel = computed(() => ({
  BITE: t('incidents.typeBite'), FALL: t('incidents.typeFall'), SCRATCH: t('incidents.typeScratch'),
  BUMP: t('incidents.typeBump'), ILLNESS: t('incidents.typeIllness'), BEHAVIOUR: t('incidents.typeBehaviour'),
  OTHER: t('incidents.typeOther'),
}))
const sev = { MINOR:'sc-chip-neutral', MODERATE:'sc-chip-warning', SERIOUS:'sc-chip-danger' }
async function removeIncident(id) {
  if (!confirm('Delete this incident record?')) return
  await $fetch('/api/admin/incidents/delete', { method: 'POST', body: { id } })
  await refresh()
}

function addParty() { f.parties.push({ childId: '', role: 'AFFECTED', injury: '', revealToOthers: false, roomId: '' }) }
function removeParty(i) { f.parties.splice(i, 1) }
if (!f.parties.length) { addParty(); addParty() }

async function save() {
  err.value=''; ok.value=''; busy.value=true
  try {
    await $fetch('/api/staff/incidents', { method:'POST', body:{ ...f, parties: f.parties.filter(p=>p.childId) } })
    ok.value = 'Incident recorded and the families have been notified.'
    Object.assign(f, { description:'', action_taken:'', location:'', firstAid:false, parties:[] })
    addParty(); addParty(); show.value = false
    await refresh()
  } catch(e){ err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value=false }
}
const multi = computed(() => f.parties.filter(p => p.childId).length > 1)
// Incidents are not blocked for a child who never checked in — an injury can happen
// before the scan — but the teacher is warned, in case the child or date is wrong.
const { data: presentIds } = await useFetch('/api/staff/present', { query: computed(() => ({ date: (f.happenedAt || '').slice(0, 10) || undefined })) })
const notIn = (childId) => childId && !(presentIds.value || []).includes(Number(childId))
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('incidents.title') }}</h1>
      <button class="sc-btn-primary ml-auto" @click="show = !show">{{ show ? t('common.close') : '+ ' + t('incidents.record') }}</button>
    </div>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section v-if="show" class="sc-card p-5 space-y-4">
      <div class="grid sm:grid-cols-4 gap-3">
        <div>
          <label class="sc-label" for="ty">{{ t('incidents.kind') }}</label>
          <select id="ty" v-model="f.type" class="sc-input"><option v-for="ty in types" :key="ty" :value="ty">{{ typeLabel[ty] }}</option></select>
        </div>
        <div>
          <label class="sc-label" for="sv">{{ t('incidents.howSerious') }}</label>
          <select id="sv" v-model="f.severity" class="sc-input">
            <option value="MINOR">{{ t('incidents.minor') }}</option><option value="MODERATE">{{ t('incidents.moderate') }}</option><option value="SERIOUS">{{ t('incidents.serious') }}</option>
          </select>
        </div>
        <div><label class="sc-label" for="ha">{{ t('incidents.when') }}</label><input id="ha" v-model="f.happenedAt" type="datetime-local" class="sc-input" /></div>
        <div><label class="sc-label" for="lo">{{ t('incidents.where') }}</label><input id="lo" v-model="f.location" class="sc-input" placeholder="e.g. Play area" /></div>
      </div>

      <div>
        <div class="flex items-center gap-2 mb-2">
          <span class="sc-label !mb-0">{{ t('incidents.involved') }}</span>
          <button class="sc-btn-ghost h-8" @click="addParty">+ {{ t('incidents.addChild') }}</button>
        </div>
        <div v-for="(p, i) in f.parties" :key="i" class="grid sm:grid-cols-12 gap-2 items-end mb-2 p-2 border border-sc-n200 rounded-md">
          <div class="sm:col-span-2">
            <label class="sc-label">{{ t('common.classroom') }}</label>
            <select v-model="p.roomId" class="sc-input" @change="p.childId = ''">
              <option value="">{{ t('common.all') }}</option>
              <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
            </select>
          </div>
          <div class="sm:col-span-3">
            <label class="sc-label">{{ t('common.child') }}</label>
            <select v-model="p.childId" class="sc-input">
              <option value="">{{ t('common.chooseOne') }}</option>
              <option v-for="c in childrenForRoom(p.roomId)" :key="c.id" :value="c.id">{{ c.full_name }}</option>
            </select>
            <p v-if="notIn(p.childId)" class="text-[12px] text-sc-warning-700 mt-1">⚠ {{ t('incidents.notCheckedIn') }}</p>
          </div>
          <div class="sm:col-span-2">
            <label class="sc-label">{{ t('incidents.theirPart') }}</label>
            <select v-model="p.role" class="sc-input">
              <option value="AFFECTED">{{ t('incidents.wasHurt') }}</option>
              <option value="INITIATOR">{{ t('incidents.causedIt') }}</option>
              <option value="WITNESS">{{ t('incidents.witness') }}</option>
            </select>
          </div>
          <div class="sm:col-span-3">
            <label class="sc-label">{{ t('incidents.injury') }}</label>
            <input v-model="p.injury" class="sc-input" placeholder="e.g. red mark on left arm" />
          </div>
          <div class="sm:col-span-2 flex items-center gap-2 pb-2">
            <label class="flex items-center gap-1.5 text-[12px]">
              <input type="checkbox" v-model="p.revealToOthers" /> {{ t('incidents.revealName') }}
            </label>
            <button class="text-sc-danger-700 text-[13px] ml-auto" @click="removeParty(i)">✕</button>
          </div>
        </div>
        <p v-if="multi" class="sc-hint">
          Each family sees their own child named. A child whose <strong>Reveal name</strong> is off appears to the other family as "another child" — so do not write that child's name in the description below.
        </p>
      </div>

      <div>
        <label class="sc-label" for="de">{{ t('incidents.whatHappened') }}</label>
        <textarea id="de" v-model="f.description" rows="3" class="sc-input h-auto py-2"
                  placeholder="Both families read this. Say &quot;the other child&quot; rather than a name unless that name is revealed." />
      </div>
      <div>
        <label class="sc-label" for="ac">{{ t('incidents.actionTaken') }}</label>
        <textarea id="ac" v-model="f.action_taken" rows="2" class="sc-input h-auto py-2" :placeholder="t('incidents.actionPlaceholder')" />
      </div>
      <label class="flex items-center gap-2 text-[13px]"><input type="checkbox" v-model="f.firstAid" /> {{ t('incidents.firstAid') }}</label>

      <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
        <button class="sc-btn-secondary" @click="show=false">{{ t('common.cancel') }}</button>
        <button class="sc-btn-primary" :disabled="busy || !f.description || !f.parties.some(p=>p.childId)" @click="save">
          {{ busy ? t('common.saving') : t('incidents.saveNotify') }}
        </button>
      </div>
    </section>

    <div class="space-y-3">
      <article v-for="i in incidents" :key="i.id" class="sc-card p-4">
        <div class="flex items-center gap-2 flex-wrap mb-2">
          <span :class="sev[i.severity]">{{ i.severity.toLowerCase() }}</span>
          <strong class="text-sc-n900">{{ typeLabel[i.type] }}</strong>
          <span v-if="i.first_aid" class="sc-chip-warning">{{ t('incidents.firstAid') }}</span>
          <span v-if="i.classroom" class="sc-chip-honey">{{ i.classroom }}</span>
          <span class="text-[12px] text-sc-n500 ml-auto tnum">{{ new Date(i.happened_at).toLocaleString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
          <button v-if="isAdmin" class="sc-btn-ghost h-7 w-7 px-0 text-sc-danger-700" title="Delete" @click="removeIncident(i.id)">✕</button>
        </div>
        <p class="text-sc-n700 text-[14px]">{{ i.description }}</p>
        <p v-if="i.action_taken" class="text-[13px] text-sc-n500 mt-1"><strong>{{ t('incidents.action') }}:</strong> {{ i.action_taken }}</p>
        <ul class="flex flex-wrap gap-2 mt-2">
          <li v-for="(p, j) in i.parties" :key="j" class="sc-chip-neutral">
            {{ p.nickname || p.child }} · {{ p.role.toLowerCase() }}
            <span v-if="!p.reveal" title="Other families see this child as &quot;another child&quot;">🔒</span>
            <span v-if="p.acknowledged" class="text-sc-success-700">✓ {{ t('incidents.seen') }}</span>
          </li>
        </ul>
      </article>
      <div v-if="!incidents?.length" class="sc-card p-10 text-center text-sc-n500">{{ t('incidents.none') }}</div>
    </div>
  </div>
</template>
