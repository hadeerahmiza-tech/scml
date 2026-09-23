<script setup>
definePageMeta({ title: 'Fee plans' })
const { data: plans, refresh } = await useFetch('/api/admin/fees')
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: allChildren } = await useFetch('/api/admin/children')
const money = (n) => 'RM ' + Number(n||0).toFixed(2)
const show = ref(false); const busy = ref(false); const err = ref('')
const programs = ['BABY_1','BABY_2','TODDLER','PLAYSCHOOL','TADIKA','TRANSIT']
const targetMode = ref('CLASS') // CLASS | CHILD — mutually exclusive targeting
const f = reactive({ name:'', amount:'', cycle:'MONTHLY', program:'TODDLER', classroomId:'', childId:'', excludedChildIds:[] })

const classChildren = computed(() => {
  if (!f.classroomId) return []
  return (allChildren.value || []).filter(c => c.classroom_id === Number(f.classroomId))
})

async function save() {
  err.value=''; busy.value=true
  try {
    const body = targetMode.value === 'CHILD'
      ? { name: f.name, amount: f.amount, cycle: f.cycle, childId: f.childId }
      : { name: f.name, amount: f.amount, cycle: f.cycle, program: f.program, classroomId: f.classroomId, excludedChildIds: f.excludedChildIds }
    await $fetch('/api/admin/fees',{method:'POST',body})
    show.value=false; f.name=''; f.amount=''; f.excludedChildIds=[]; await refresh()
  }
  catch(e){ err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value=false }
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
        <thead><tr><th>Plan</th><th>Targets</th><th>Cycle</th><th class="text-right">Amount</th></tr></thead>
        <tbody>
          <tr v-for="p in plans" :key="p.id">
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
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
