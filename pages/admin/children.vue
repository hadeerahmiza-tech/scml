<script setup>
definePageMeta({ title: 'Children' })
const q = ref(''); const room = ref('')
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: children, refresh } = await useFetch('/api/admin/children', {
  query: computed(() => ({ q: q.value || undefined, classroomId: room.value || undefined })),
})
const showUnmask = ref(false); const reason = ref('')
const showAdd = ref(false)
const preview = ref(null)
const { user } = useAuth()
const isAdmin = computed(() => user.value?.role === 'ADMIN')
function added() { showAdd.value = false; refresh() }
function exportUrl(format) {
  const p = new URLSearchParams({ report: 'children' })
  if (format) p.set('format', format)
  return '/api/admin/export?' + p
}
function exportUnmasked() {
  if (reason.value.trim().length < 5) return
  location.href = `/api/admin/export?report=children&unmasked=true&reason=${encodeURIComponent(reason.value)}`
  showUnmask.value = false; reason.value = ''
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3 flex-wrap">
      <h1 class="text-xl font-semibold">Children</h1>
      <span class="sc-chip-neutral">{{ children?.length || 0 }}</span>
      <div class="ml-auto flex gap-2">
        <template v-if="isAdmin">
          <button class="sc-btn-primary" @click="showAdd = true">+ Add a child</button>
          <NuxtLink to="/admin/import" class="sc-btn-secondary">↥ Import from Excel</NuxtLink>
          <a :href="exportUrl()" class="sc-btn-secondary">↧ Export</a>
          <a :href="exportUrl('import')" class="sc-btn-secondary" title="Same columns as the import template, so you can edit and re-import">↧ Export in import format</a>
          <button class="sc-btn-ghost" @click="showUnmask = true">Export with full IDs</button>
        </template>
      </div>
    </div>

    <div class="sc-card p-3 flex gap-3 flex-wrap items-end">
      <div class="flex-1 min-w-[220px]">
        <label class="sc-label" for="s">Search</label>
        <input id="s" v-model="q" class="sc-input" placeholder="Name, nickname or MyKid" />
      </div>
      <div class="min-w-[180px]">
        <label class="sc-label" for="r">Classroom</label>
        <select id="r" v-model="room" class="sc-input">
          <option value="">All classrooms</option>
          <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }}</option>
        </select>
      </div>
    </div>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead>
          <tr>
            <th>Child</th><th v-if="isAdmin">MyKid</th><th>Age</th><th>Classroom</th>
            <th>Program</th><th>Guardian</th><th>Health</th><th v-if="isAdmin">Source</th><th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in children" :key="c.id">
            <td>
              <div class="flex items-center gap-2.5">
                <ChildAvatar :name="c.nickname || c.full_name" :file-id="c.photo_file_id" :size="32" />
                <div>
                  <div class="font-medium text-sc-n900">{{ c.full_name }}</div>
                  <div class="text-[12px] text-sc-n500">{{ c.nickname }}</div>
                </div>
              </div>
            </td>
            <td v-if="isAdmin" class="tnum text-sc-n500">{{ c.mykid_no }}</td>
            <td class="tnum">{{ c.age }}</td>
            <td><span class="sc-chip-honey">{{ c.classroom?.name || '—' }}</span></td>
            <td class="text-[12px] text-sc-n500">{{ c.program }}</td>
            <td>
              <div class="text-[13px]">{{ c.primary_guardian || '—' }}</div>
              <div v-if="isAdmin" class="text-[12px] text-sc-n500 tnum">{{ c.guardian_phone }}</div>
            </td>
            <td>
              <span v-if="c.allergies" class="sc-chip-danger">⚠ {{ c.allergies }}</span>
              <span v-if="!c.photo_consent" class="sc-chip-neutral ml-1">No photos</span>
            </td>
            <td v-if="isAdmin">
              <span v-if="c.import_batch_id" class="sc-chip-info">Imported</span>
              <span v-else-if="c.source==='PARENT'" class="sc-chip-honey">By parent</span>
              <span v-else class="sc-chip-neutral">Manual</span>
            </td>
            <td class="text-right">
              <button class="sc-btn-ghost h-8 w-8 px-0" :title="`View ${c.full_name}`"
                      :aria-label="`View ${c.full_name}`" @click="preview = c.id"><IconView /></button>
            </td>
          </tr>
          <tr v-if="!children?.length">
            <td colspan="9" class="text-center py-12">
              <div class="text-sc-n500 mb-3">No children yet.</div>
              <div class="flex gap-2 justify-center">
                <button class="sc-btn-primary" @click="showAdd = true">+ Add a child</button>
                <NuxtLink to="/admin/import" class="sc-btn-secondary">Import from Excel</NuxtLink>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ChildPreview v-if="preview" :child-id="preview" @close="preview = null" />

    <div v-if="showAdd" class="fixed inset-0 bg-black/40 overflow-y-auto p-4 z-50" @click.self="showAdd=false">
      <div class="sc-card p-6 w-full max-w-3xl mx-auto my-4">
        <h2 class="text-lg font-semibold mb-1">Add a child</h2>
        <p class="sc-hint mb-4">For one child at a time. For a whole intake, use <NuxtLink to="/admin/import" class="text-sc-orange-700">Import from Excel</NuxtLink>.</p>
        <AddChildForm :rooms="rooms" @saved="added" @close="showAdd=false" />
      </div>
    </div>

    <div v-if="showUnmask" class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50" @click.self="showUnmask=false">
      <div class="sc-card p-5 w-full max-w-md">
        <h2 class="font-semibold mb-1">Export with full ID numbers</h2>
        <p class="sc-hint mb-3">MyKid numbers are masked by default. A full-ID export is recorded in the audit log against your name.</p>
        <label class="sc-label" for="why">Reason (required)</label>
        <input id="why" v-model="reason" class="sc-input" placeholder="e.g. JKM annual inspection submission" />
        <div class="flex gap-2 justify-end mt-4">
          <button class="sc-btn-secondary" @click="showUnmask=false">Cancel</button>
          <button class="sc-btn-danger" :disabled="reason.trim().length<5" @click="exportUnmasked">Export with full IDs</button>
        </div>
      </div>
    </div>
  </div>
</template>
