<script setup>
definePageMeta({ title: 'Fee plans' })
const { data: plans, refresh } = await useFetch('/api/admin/fees')
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: allChildren } = await useFetch('/api/admin/children')
const money = (n) => 'RM ' + Number(n||0).toFixed(2)
const show = ref(false); const busy = ref(false); const err = ref('')
const programs = ['BABY_1','BABY_2','TODDLER','PLAYSCHOOL','TADIKA','TRANSIT']
const targetMode = ref('CLASS') // CLASS | CHILD — mutually exclusive targeting
const f = reactive({ name:'', amount:'', cycle:'MONTHLY', program:'TODDLER', classroomId:'', childId:'', excludedChildIds:[], centre_id:'' })
const { centres, multi: multiBranch, soleCentreId } = await useCentres()

const classChildren = computed(() => {
  if (!f.classroomId) return []
  return (allChildren.value || []).filter(c => c.classroom_id === Number(f.classroomId))
})

async function save() {
  err.value=''; busy.value=true
  try {
    const body = targetMode.value === 'CHILD'
      ? { name: f.name, amount: f.amount, cycle: f.cycle, childId: f.childId }
      : { name: f.name, amount: f.amount, cycle: f.cycle, program: f.program, classroomId: f.classroomId, excludedChildIds: f.excludedChildIds, centre_id: f.centre_id || undefined }
    await $fetch('/api/admin/fees',{method:'POST',body})
    show.value=false; f.name=''; f.amount=''; f.excludedChildIds=[]; await refresh()
  }
  catch(e){ err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value=false }
}

const toggleBusy = ref(null)
async function toggleActive(p) {
  toggleBusy.value = p.id
  try { await $fetch('/api/admin/fees/status', { method:'PUT', body:{ id:p.id, active: !p.is_active } }); await refresh() }
  finally { toggleBusy.value = null }
}

const deleteBusy = ref(null)
async function deletePlan(p) {
  if (!confirm(`Permanently delete "${p.name}"? This cannot be undone — past invoices keep their amounts, but this plan will no longer apply.`)) return
  deleteBusy.value = p.id
  try { await $fetch('/api/admin/fees/delete', { method:'POST', body:{ id:p.id } }); await refresh() }
  catch(e) { alert(e?.data?.message || 'Could not delete.') }
  finally { deleteBusy.value = null }
}

const editing = ref(null) // the plan whose exclusions are being edited
const editExcluded = ref([])
const editErr = ref(''); const editBusy = ref(false)
function planClassChildren(p) {
  if (!p.classroom_id) return []
  return (allChildren.value || []).filter(c => c.classroom_id === p.classroom_id)
}
function openEdit(p) { editing.value = p; editExcluded.value = [...(p.excluded_child_ids || [])]; editErr.value = '' }
async function saveExclusions() {
  editErr.value = ''; editBusy.value = true
  try {
    await $fetch('/api/admin/fees/exclusions', { method:'PUT', body:{ id: editing.value.id, excludedChildIds: editExcluded.value } })
    editing.value = null; await refresh()
  } catch(e) { editErr.value = e?.data?.message || 'Could not save.' }
  finally { editBusy.value = false }
}
</script>
<template>
  <div class="space-y-4 max-w-4xl">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">Fee plans</h1>
      <button class="sc-btn-primary ml-auto" @click="show = !show">+ Add a fee plan</button>
    </div>
    <p class="sc-hint">Invoice generation picks the plan matching a child's classroom first, then their programme.</p>

    <section v-if="show" class="sc-card p-4 space-y-3">
      <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>

      <div class="flex gap-2">
        <button class="px-3 py-1.5 rounded-full border text-[13px]" :class="targetMode==='CLASS' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'" @click="targetMode='CLASS'">Class / programme</button>
        <button class="px-3 py-1.5 rounded-full border text-[13px]" :class="targetMode==='CHILD' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'" @click="targetMode='CHILD'">One specific child</button>
      </div>

      <div class="grid sm:grid-cols-4 gap-3">
        <BranchPicker v-if="multiBranch" v-model="f.centre_id" :centres="centres" id="fp-branch" />
        <div class="sm:col-span-2"><label class="sc-label" for="nm">Name</label><input id="nm" v-model="f.name" class="sc-input" placeholder="Toddler programme" /></div>
        <div><label class="sc-label" for="am">Amount (RM)</label><input id="am" v-model="f.amount" class="sc-input tnum" inputmode="decimal" /></div>
        <div>
          <label class="sc-label" for="cy">Cycle</label>
          <select id="cy" v-model="f.cycle" class="sc-input"><option value="MONTHLY">Monthly</option><option value="TERM">Per term</option><option value="ONE_OFF">One off</option></select>
        </div>

        <template v-if="targetMode==='CLASS'">
          <div>
            <label class="sc-label" for="pg">Programme</label>
            <select id="pg" v-model="f.program" class="sc-input"><option v-for="p in programs" :key="p" :value="p">{{ p }}</option></select>
          </div>
          <div class="sm:col-span-2">
            <label class="sc-label" for="cl">Specific classroom (optional)</label>
            <select id="cl" v-model="f.classroomId" class="sc-input">
              <option value="">Any classroom in that programme</option>
              <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
            </select>
          </div>
        </template>

        <div v-else class="sm:col-span-3">
          <label class="sc-label" for="ch">Child</label>
          <select id="ch" v-model="f.childId" class="sc-input">
            <option value="">Choose a child…</option>
            <option v-for="c in allChildren" :key="c.id" :value="c.id">{{ c.full_name }} — {{ c.classroom?.name || '(pending)' }}</option>
          </select>
          <p class="sc-hint mt-1">Bills only this child, alongside whatever their normal class/programme fee already is.</p>
        </div>
      </div>

      <div v-if="targetMode==='CLASS' && f.classroomId && classChildren.length" class="border border-sc-n200 rounded-md p-3">
        <p class="sc-label mb-2">Exclude specific children (e.g. a concert fee only participants pay)</p>
        <div class="flex flex-wrap gap-2">
          <label v-for="c in classChildren" :key="c.id" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
                 :class="f.excludedChildIds.includes(c.id) ? 'bg-sc-danger-50 border-sc-danger-700 text-sc-danger-700 line-through' : 'border-sc-n300'">
            <input type="checkbox" :value="c.id" v-model="f.excludedChildIds" class="hidden" />{{ c.full_name }}
          </label>
        </div>
        <p class="sc-hint mt-2">Checked = excluded from this fee.</p>
      </div>

      <button class="sc-btn-primary" :disabled="busy || !f.name || !f.amount || (targetMode==='CHILD' && !f.childId)" @click="save">Save fee plan</button>
    </section>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>Plan</th><th>Targets</th><th>Cycle</th><th class="text-right">Amount</th><th>Status</th><th></th></tr></thead>
        <tbody>
          <tr v-for="p in plans" :key="p.id" :class="!p.is_active && 'opacity-60'">
            <td class="font-medium text-sc-n900">{{ p.name }}</td>
            <td>
              <span v-if="p.child" class="sc-chip-honey">only {{ p.child }}</span>
              <template v-else>
                <span class="sc-chip-neutral">{{ p.program || 'any' }}</span>
                <span v-if="p.classroom" class="text-sc-n500 text-[12px] ml-1">{{ p.classroom }}</span>
                <span v-if="p.excluded_child_ids?.length" class="sc-chip-danger ml-1">{{ p.excluded_child_ids.length }} excluded</span>
              </template>
            </td>
            <td class="text-[12px] text-sc-n500">{{ p.cycle.toLowerCase() }}</td>
            <td class="text-right tnum font-semibold">{{ money(p.amount) }}</td>
            <td><span :class="p.is_active ? 'sc-chip-success' : 'sc-chip-neutral'">{{ p.is_active ? 'active' : 'deactivated' }}</span></td>
            <td class="text-right whitespace-nowrap">
              <button v-if="!p.child" class="sc-btn-ghost text-[12px] px-2 h-8" @click="openEdit(p)">Exclusions</button>
              <button class="sc-btn-ghost text-[12px] px-2 h-8" :class="p.is_active ? 'text-sc-danger-700' : 'text-sc-success-700'"
                      :disabled="toggleBusy===p.id" @click="toggleActive(p)">{{ p.is_active ? 'Deactivate' : 'Activate' }}</button>
              <button class="sc-btn-ghost text-[12px] px-2 h-8 text-sc-danger-700" :disabled="deleteBusy===p.id" @click="deletePlan(p)">Delete</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="editing" class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50" @click.self="editing=null">
      <div class="sc-card p-5 w-full max-w-md">
        <h2 class="font-semibold mb-1">Exclusions — {{ editing.name }}</h2>
        <p class="sc-hint mb-3">Checked children are skipped by this fee plan.</p>
        <p v-if="editErr" class="text-[13px] text-sc-danger-700 mb-2">⚠ {{ editErr }}</p>
        <div v-if="planClassChildren(editing).length" class="flex flex-wrap gap-2 max-h-60 overflow-y-auto">
          <label v-for="c in planClassChildren(editing)" :key="c.id" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
                 :class="editExcluded.includes(c.id) ? 'bg-sc-danger-50 border-sc-danger-700 text-sc-danger-700 line-through' : 'border-sc-n300'">
            <input type="checkbox" :value="c.id" v-model="editExcluded" class="hidden" />{{ c.full_name }}
          </label>
        </div>
        <p v-else class="sc-hint">This plan targets a whole programme, not one classroom — pick a classroom-scoped plan to exclude individual children, or the excluded list still applies by ID even without a roster shown here.</p>
        <div class="flex gap-2 justify-end mt-4">
          <button class="sc-btn-secondary" @click="editing=null">Cancel</button>
          <button class="sc-btn-primary" :disabled="editBusy" @click="saveExclusions">Save</button>
        </div>
      </div>
    </div>
  </div>
</template>
