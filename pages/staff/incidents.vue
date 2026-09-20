<script setup>
definePageMeta({ title: 'Incidents' })
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: children } = await useFetch('/api/admin/children')
const { data: incidents, refresh } = await useFetch('/api/staff/incidents')
const show = ref(false); const busy = ref(false); const err = ref(''); const ok = ref('')

const f = reactive({
  type: 'BITE', severity: 'MINOR', happenedAt: new Date().toISOString().slice(0,16),
  location: '', description: '', action_taken: '', firstAid: false, classroomId: '',
  parties: [],
})
const types = ['BITE','FALL','SCRATCH','BUMP','ILLNESS','BEHAVIOUR','OTHER']
const sev = { MINOR:'sc-chip-neutral', MODERATE:'sc-chip-warning', SERIOUS:'sc-chip-danger' }

function addParty() { f.parties.push({ childId: '', role: 'AFFECTED', injury: '', revealToOthers: false }) }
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
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">Incident register</h1>
      <button class="sc-btn-primary ml-auto" @click="show = !show">{{ show ? 'Close' : '+ Record an incident' }}</button>
    </div>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section v-if="show" class="sc-card p-5 space-y-4">
      <div class="grid sm:grid-cols-4 gap-3">
        <div>
          <label class="sc-label" for="ty">What kind</label>
          <select id="ty" v-model="f.type" class="sc-input"><option v-for="t in types" :key="t" :value="t">{{ t.toLowerCase() }}</option></select>
        </div>
        <div>
          <label class="sc-label" for="sv">How serious</label>
          <select id="sv" v-model="f.severity" class="sc-input">
            <option value="MINOR">Minor</option><option value="MODERATE">Moderate</option><option value="SERIOUS">Serious</option>
          </select>
        </div>
        <div><label class="sc-label" for="ha">When</label><input id="ha" v-model="f.happenedAt" type="datetime-local" class="sc-input" /></div>
        <div><label class="sc-label" for="lo">Where</label><input id="lo" v-model="f.location" class="sc-input" placeholder="e.g. Play area" /></div>
      </div>

      <div>
        <div class="flex items-center gap-2 mb-2">
          <span class="sc-label !mb-0">Children involved</span>
          <button class="sc-btn-ghost h-8" @click="addParty">+ Add another child</button>
        </div>
        <div v-for="(p, i) in f.parties" :key="i" class="grid sm:grid-cols-12 gap-2 items-end mb-2 p-2 border border-sc-n200 rounded-md">
          <div class="sm:col-span-4">
            <label class="sc-label">Child</label>
            <select v-model="p.childId" class="sc-input">
              <option value="">Choose…</option>
              <option v-for="c in children" :key="c.id" :value="c.id">{{ c.full_name }}</option>
            </select>
          </div>
          <div class="sm:col-span-3">
            <label class="sc-label">Their part</label>
            <select v-model="p.role" class="sc-input">
              <option value="AFFECTED">Was hurt / affected</option>
              <option value="INITIATOR">Caused it</option>
              <option value="WITNESS">Witness</option>
            </select>
          </div>
          <div class="sm:col-span-3">
            <label class="sc-label">Injury</label>
            <input v-model="p.injury" class="sc-input" placeholder="e.g. red mark on left arm" />
          </div>
          <div class="sm:col-span-2 flex items-center gap-2 pb-2">
            <label class="flex items-center gap-1.5 text-[12px]">
              <input type="checkbox" v-model="p.revealToOthers" /> Reveal name
            </label>
            <button class="text-sc-danger-700 text-[13px] ml-auto" @click="removeParty(i)">✕</button>
          </div>
        </div>
        <p v-if="multi" class="sc-hint">
          Each family sees their own child named. A child whose <strong>Reveal name</strong> is off appears to the other family as "another child" — so do not write that child's name in the description below.
        </p>
      </div>

      <div>
        <label class="sc-label" for="de">What happened</label>
        <textarea id="de" v-model="f.description" rows="3" class="sc-input h-auto py-2"
                  placeholder="Both families read this. Say &quot;the other child&quot; rather than a name unless that name is revealed." />
      </div>
      <div>
        <label class="sc-label" for="ac">What you did about it</label>
        <textarea id="ac" v-model="f.action_taken" rows="2" class="sc-input h-auto py-2" placeholder="Comforted, cleaned the area, applied a cold compress…" />
      </div>
      <label class="flex items-center gap-2 text-[13px]"><input type="checkbox" v-model="f.firstAid" /> First aid was given</label>

      <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
        <button class="sc-btn-secondary" @click="show=false">Cancel</button>
        <button class="sc-btn-primary" :disabled="busy || !f.description || !f.parties.some(p=>p.childId)" @click="save">
          {{ busy ? 'Saving…' : 'Record and notify families' }}
        </button>
      </div>
    </section>

    <div class="space-y-3">
      <article v-for="i in incidents" :key="i.id" class="sc-card p-4">
        <div class="flex items-center gap-2 flex-wrap mb-2">
          <span :class="sev[i.severity]">{{ i.severity.toLowerCase() }}</span>
          <strong class="text-sc-n900">{{ i.type.toLowerCase() }}</strong>
          <span v-if="i.first_aid" class="sc-chip-warning">first aid given</span>
          <span v-if="i.classroom" class="sc-chip-honey">{{ i.classroom }}</span>
          <span class="text-[12px] text-sc-n500 ml-auto tnum">{{ new Date(i.happened_at).toLocaleString('en-GB') }}</span>
        </div>
        <p class="text-sc-n700 text-[14px]">{{ i.description }}</p>
        <p v-if="i.action_taken" class="text-[13px] text-sc-n500 mt-1"><strong>Action:</strong> {{ i.action_taken }}</p>
        <ul class="flex flex-wrap gap-2 mt-2">
          <li v-for="(p, j) in i.parties" :key="j" class="sc-chip-neutral">
            {{ p.nickname || p.child }} · {{ p.role.toLowerCase() }}
            <span v-if="!p.reveal" title="Other families see this child as &quot;another child&quot;">🔒</span>
            <span v-if="p.acknowledged" class="text-sc-success-700">✓ seen</span>
          </li>
        </ul>
      </article>
      <div v-if="!incidents?.length" class="sc-card p-10 text-center text-sc-n500">No incidents recorded. Long may it last.</div>
    </div>
  </div>
</template>
