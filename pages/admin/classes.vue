<script setup>
const { t } = useLang()
definePageMeta({ title: 'nav.classrooms' })
const { data: rooms, refresh } = await useFetch('/api/admin/classes')
const { data: users } = await useFetch('/api/admin/users', { query: { role: 'TEACHER' } })
const showAdd = ref(false); const busy = ref(false); const err = ref('')
const editingId = ref(null) // null = adding, otherwise the classroom being edited
const f = reactive({ name:'', program:'TODDLER', capacity:12, notes:'', teacherIds:[], centre_id:'' })
const { centres, multi: multiBranch, soleCentreId } = await useCentres()
const programs = ['BABY_1','BABY_2','TODDLER','PLAYSCHOOL','TADIKA','TRANSIT']
function openAdd() {
  editingId.value = null
  Object.assign(f, { name:'', program:'TODDLER', capacity:12, notes:'', teacherIds:[], centre_id: soleCentreId.value })
  err.value = ''; showAdd.value = true
}
function openEdit(r) {
  editingId.value = r.id
  Object.assign(f, { name:r.name, program:r.program, capacity:r.capacity, notes:r.notes||'', teacherIds:[...r.teacherIds], centre_id:'' })
  err.value = ''; showAdd.value = true
}
async function save() {
  err.value=''; busy.value=true
  try {
    if (editingId.value) await $fetch('/api/admin/classes/update', { method:'PUT', body:{ id: editingId.value, ...f } })
    else await $fetch('/api/admin/classes', { method:'POST', body:{...f} })
    showAdd.value=false; await refresh()
  } catch(e){ err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value=false }
}
async function removeRoom(r) {
  const msg = r.enrolled > 0
    ? `Delete "${r.name}"? ${r.enrolled} child(ren) will show as (pending) until reassigned to a new class.`
    : `Delete "${r.name}"?`
  if (!confirm(msg)) return
  await $fetch('/api/admin/classes/delete', { method: 'POST', body: { id: r.id } })
  await refresh()
}
</script>
<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('classes.title') }}</h1>
      <span class="sc-chip-neutral">{{ rooms?.length || 0 }}</span>
      <div class="ml-auto flex gap-2">
        <button class="sc-btn-primary" @click="openAdd">+ {{ t('classes.addClassroom') }}</button>
        <NuxtLink to="/admin/import" class="sc-btn-secondary">↥ {{ t('nav.import') }}</NuxtLink>
        <a href="/api/admin/export?report=classrooms" class="sc-btn-secondary">↧ {{ t('children.exportBtn') }}</a>
      </div>
    </div>
    <div v-if="showAdd" class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50" @click.self="showAdd=false">
      <div class="sc-card sc-modal p-6 w-full max-w-lg space-y-3">
        <h2 class="text-lg font-semibold">{{ editingId ? t('classes.editClassroom') : t('classes.addClassroom') }}</h2>
        <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>
        <div class="grid sm:grid-cols-2 gap-3">
          <BranchPicker v-if="multiBranch && !editingId" v-model="f.centre_id" :centres="centres" id="cl-branch" />
          <div><label class="sc-label" for="nm">{{ t('common.name') }}</label><input id="nm" v-model="f.name" class="sc-input" placeholder="e.g. Rama-rama" /></div>
          <div>
            <label class="sc-label" for="pg">{{ t('classes.programme') }}</label>
            <select id="pg" v-model="f.program" class="sc-input"><option v-for="p in programs" :key="p" :value="p">{{ p }}</option></select>
          </div>
          <div><label class="sc-label" for="cp">{{ t('classes.capacity') }}</label><input id="cp" v-model="f.capacity" type="number" class="sc-input tnum" /></div>
          <div><label class="sc-label" for="nt">{{ t('common.notes') }}</label><input id="nt" v-model="f.notes" class="sc-input" /></div>
        </div>
        <div>
          <span class="sc-label">{{ t('classes.teachers') }}</span>
          <div class="flex flex-wrap gap-2">
            <label v-for="u in users" :key="u.id" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
                   :class="f.teacherIds.includes(u.id) ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
              <input type="checkbox" :value="u.id" v-model="f.teacherIds" class="hidden" />{{ u.full_name }}
            </label>
          </div>
        </div>
        <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
          <button class="sc-btn-secondary" @click="showAdd=false">{{ t('common.cancel') }}</button>
          <button class="sc-btn-primary" :disabled="busy || !f.name" @click="save">{{ editingId ? t('common.save') : t('classes.addClassroom') }}</button>
        </div>
      </div>
    </div>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr><th>{{ t('common.classroom') }}</th><th>{{ t('children.program') }}</th><th class="text-right">{{ t('classes.enrolled') }}</th><th class="text-right">{{ t('classes.capacity') }}</th><th>{{ t('classes.teachers') }}</th><th>{{ t('common.notes') }}</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in rooms" :key="r.id">
            <td class="font-medium text-sc-n900">{{ r.name }}</td>
            <td><span class="sc-chip-neutral">{{ r.program }}</span></td>
            <td class="text-right tnum">{{ r.enrolled }}</td>
            <td class="text-right tnum text-sc-n500">{{ r.capacity }}</td>
            <td>{{ r.teachers.join(', ') || '—' }}</td>
            <td class="text-sc-n500">{{ r.notes || '—' }}</td>
            <td class="text-right whitespace-nowrap">
              <button class="sc-btn-ghost h-7 w-7 px-0" :title="t('common.edit')" @click="openEdit(r)">✎</button>
              <button class="sc-btn-ghost h-7 w-7 px-0 text-sc-danger-700" :title="t('greetings.delete')" @click="removeRoom(r)">✕</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
