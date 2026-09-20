<script setup>
definePageMeta({ title: 'Fee plans' })
const { data: plans, refresh } = await useFetch('/api/admin/fees')
const { data: rooms } = await useFetch('/api/admin/classes')
const money = (n) => 'RM ' + Number(n||0).toFixed(2)
const show = ref(false); const busy = ref(false); const err = ref('')
const programs = ['BABY_1','BABY_2','TODDLER','PLAYSCHOOL','TADIKA','TRANSIT']
const f = reactive({ name:'', amount:'', cycle:'MONTHLY', program:'TODDLER', classroomId:'' })
async function save() {
  err.value=''; busy.value=true
  try { await $fetch('/api/admin/fees',{method:'POST',body:{...f}}); show.value=false; f.name=''; f.amount=''; await refresh() }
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
      <div class="grid sm:grid-cols-4 gap-3">
        <div class="sm:col-span-2"><label class="sc-label" for="nm">Name</label><input id="nm" v-model="f.name" class="sc-input" placeholder="Toddler programme" /></div>
        <div><label class="sc-label" for="am">Amount (RM)</label><input id="am" v-model="f.amount" class="sc-input tnum" inputmode="decimal" /></div>
        <div>
          <label class="sc-label" for="cy">Cycle</label>
          <select id="cy" v-model="f.cycle" class="sc-input"><option value="MONTHLY">Monthly</option><option value="TERM">Per term</option><option value="ONE_OFF">One off</option></select>
        </div>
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
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.name || !f.amount" @click="save">Save fee plan</button>
    </section>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>Plan</th><th>Programme</th><th>Classroom</th><th>Cycle</th><th class="text-right">Amount</th></tr></thead>
        <tbody>
          <tr v-for="p in plans" :key="p.id">
            <td class="font-medium text-sc-n900">{{ p.name }}</td>
            <td><span class="sc-chip-neutral">{{ p.program || 'any' }}</span></td>
            <td>{{ p.classroom || '—' }}</td>
            <td class="text-[12px] text-sc-n500">{{ p.cycle.toLowerCase() }}</td>
            <td class="text-right tnum font-semibold">{{ money(p.amount) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
