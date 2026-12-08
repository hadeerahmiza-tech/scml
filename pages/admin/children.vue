<script setup>
const { t } = useLang()
definePageMeta({ title: 'nav.childrenList' })
const q = ref(''); const room = ref(''); const showInactive = ref(false)
const { data: rooms } = await useFetch('/api/admin/classes')
const { data: children, refresh } = await useFetch('/api/admin/children', {
  query: computed(() => ({ q: q.value || undefined, classroomId: room.value || undefined, includeInactive: showInactive.value ? 1 : undefined })),
})
const showAdd = ref(false)
const preview = ref(null)
const { user } = useAuth()
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
// Only worth a column once there are two branches to tell apart; for a single-branch
// admin every row would say the same thing.
const { multi: multiBranch } = await useCentres()
function added(r) {
  showAdd.value = false
  refresh()
  // A reactivated child opens straight away, since the point was to correct their details.
  if (r?.reactivated) preview.value = r.id
}
function exportUrl(format) {
  const p = new URLSearchParams({ report: 'children' })
  if (format) p.set('format', format)
  return '/api/admin/export?' + p
}

/**
 * A child already registered at another branch keeps their student ID. The admin here
 * enters it, sees who it is, picks the classroom, and asks; a super admin approves the
 * move. Their invoices and payments stay with the branch that issued them.
 */
const showJoin = ref(false)
const join = reactive({ studentId: '', classroomId: '', note: '' })
const found = ref(null); const joinErr = ref(''); const joinBusy = ref(false); const joinSent = ref('')
async function findStudent() {
  joinErr.value = ''; found.value = null; joinSent.value = ''
  if (!join.studentId.trim()) return
  joinBusy.value = true
  try { found.value = await $fetch('/api/admin/children/lookup', { query: { studentId: join.studentId.trim() } }) }
  catch (e) { joinErr.value = e?.data?.message || t('student.notFound') }
  finally { joinBusy.value = false }
}
async function sendJoin() {
  joinErr.value = ''; joinBusy.value = true
  try {
    await $fetch('/api/admin/transfers', { method: 'POST', body: { ...join, studentId: join.studentId.trim() } })
    joinSent.value = found.value.full_name
    Object.assign(join, { studentId: '', classroomId: '', note: '' }); found.value = null
  } catch (e) { joinErr.value = e?.data?.message || t('cp.couldNotSave') }
  finally { joinBusy.value = false }
}
function closeJoin() { showJoin.value = false; found.value = null; joinErr.value = ''; joinSent.value = '' }

const sortKey = ref('name'); const sortDir = ref(1)
function sortBy(key) {
  if (sortKey.value === key) sortDir.value *= -1
  else { sortKey.value = key; sortDir.value = 1 }
}
const sortValue = {
  name: (c) => childTopName(c).toLowerCase(),
  age: (c) => c.age_months,
  classroom: (c) => c.classroom?.name?.toLowerCase() || '￿', // unassigned sorts last
}
const sortedChildren = computed(() => {
  const list = [...(children.value || [])]
  const get = sortValue[sortKey.value]
  list.sort((a, b) => {
    const av = get(a), bv = get(b)
    return (av < bv ? -1 : av > bv ? 1 : 0) * sortDir.value
  })
  return list
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3 flex-wrap">
      <h1 class="text-xl font-semibold">{{ t('children.title') }}</h1>
      <span class="sc-chip-neutral">{{ children?.length || 0 }}</span>
      <div class="ml-auto flex gap-2">
        <template v-if="isAdmin">
          <button class="sc-btn-primary" @click="showAdd = true">+ {{ t('children.addChild') }}</button>
          <NuxtLink to="/admin/import" class="sc-btn-secondary">↥ {{ t('children.importExcel') }}</NuxtLink>
          <a :href="exportUrl()" class="sc-btn-secondary">↧ {{ t('children.exportBtn') }}</a>
          <a :href="exportUrl('import')" class="sc-btn-secondary" :title="t('childrenPage.exportImportTitle')">↧ {{ t('children.exportImportFormat') }}</a>
          <button class="sc-btn-ghost" @click="showJoin = true">⇄ {{ t('student.joinFromBranch') }}</button>
        </template>
      </div>
    </div>

    <div class="sc-card p-3 flex gap-3 flex-wrap items-end">
      <div class="flex-1 min-w-[220px]">
        <label class="sc-label" for="s">{{ t('common.search') }}</label>
        <input id="s" v-model="q" class="sc-input" :placeholder="t('children.searchPlaceholder')" />
      </div>
      <div class="min-w-[180px]">
        <label class="sc-label" for="r">{{ t('common.classroom') }}</label>
        <select id="r" v-model="room" class="sc-input">
          <option value="">{{ t('common.allClassrooms') }}</option>
          <ClassOptions :rooms="rooms" />
        </select>
      </div>
      <label v-if="isAdmin" class="flex items-center gap-1.5 text-[13px] text-sc-n700 h-9">
        <input type="checkbox" v-model="showInactive" class="w-4 h-4" /> {{ t('children.showDeactivated') }}
      </label>
    </div>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead>
          <tr>
            <th class="cursor-pointer select-none" @click="sortBy('name')">{{ t('common.child') }} <span v-if="sortKey==='name'">{{ sortDir===1 ? '▲' : '▼' }}</span></th>
            <th>{{ t('student.id') }}</th>
            <th class="cursor-pointer select-none" @click="sortBy('age')">{{ t('children.age') }} <span v-if="sortKey==='age'">{{ sortDir===1 ? '▲' : '▼' }}</span></th>
            <th class="cursor-pointer select-none" @click="sortBy('classroom')">{{ t('common.classroom') }} <span v-if="sortKey==='classroom'">{{ sortDir===1 ? '▲' : '▼' }}</span></th>
            <th v-if="multiBranch" class="cursor-pointer select-none" @click="sortBy('branch')">{{ t('common.branch') }} <span v-if="sortKey==='branch'">{{ sortDir===1 ? '▲' : '▼' }}</span></th>
            <th>{{ t('children.program') }}</th><th>{{ t('children.guardian') }}</th><th>{{ t('children.health') }}</th><th v-if="isAdmin">{{ t('children.source') }}</th><th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in sortedChildren" :key="c.id">
            <td>
              <div class="flex items-center gap-2.5">
                <ChildAvatar :name="childTopName(c)" :file-id="c.photo_file_id" :size="32" />
                <div>
                  <div class="font-medium text-sc-n900">{{ childTopName(c) }}</div>
                  <div v-if="c.full_name !== childTopName(c)" class="text-[12px] text-sc-n500">{{ c.full_name }}</div>
                </div>
              </div>
            </td>
            <td class="tnum text-sc-n500">{{ c.student_id }}</td>
            <td class="tnum">{{ c.age_months >= 12 ? t('cp.ageYearsMonths', { y: Math.floor(c.age_months / 12), m: c.age_months % 12 }) : t('cp.ageMonthsShort', { n: c.age_months }) }}</td>
            <td>
              <span :class="c.classroom?.name ? 'sc-chip-honey' : 'sc-chip-warning'">{{ c.classroom?.name || t('cp.pending') }}</span>
              <span v-if="c.status === 'WITHDRAWN'" class="sc-chip-danger ml-1">{{ t('cp.deactivated') }}</span>
            </td>
            <td v-if="multiBranch"><span class="sc-chip-info">{{ c.branch }}</span></td>
            <td class="text-[12px] text-sc-n500">{{ c.program ? t('program.' + c.program) : '—' }}</td>
            <td>
              <div class="text-[13px]">
                {{ c.primary_guardian || '—' }}
                <span v-if="c.primary_guardian_relationship" class="text-sc-n500">({{ t('rel.' + c.primary_guardian_relationship) }})</span>
              </div>
              <div v-if="isAdmin" class="text-[12px] text-sc-n500 tnum">{{ c.guardian_phone }}</div>
            </td>
            <td>
              <span v-if="c.allergies" class="sc-chip-danger">⚠ {{ c.allergies }}</span>
              <span v-if="!c.photo_consent" class="sc-chip-neutral ml-1">{{ t('children.noPhotos') }}</span>
            </td>
            <td v-if="isAdmin">
              <span v-if="c.import_batch_id" class="sc-chip-info">{{ t('children.imported') }}</span>
              <span v-else-if="c.source==='PARENT'" class="sc-chip-honey">{{ t('children.byParent') }}</span>
              <span v-else class="sc-chip-neutral">{{ t('children.manual') }}</span>
            </td>
            <td class="text-right">
              <button class="sc-btn-ghost h-8 w-8 px-0" :title="t('children.viewChild', { name: c.full_name })"
                      :aria-label="t('children.viewChild', { name: c.full_name })" @click="preview = c.id"><IconView /></button>
            </td>
          </tr>
          <tr v-if="!children?.length">
            <td :colspan="multiBranch ? 10 : 9" class="text-center py-12">
              <div class="text-sc-n500 mb-3">{{ t('children.none') }}</div>
              <div class="flex gap-2 justify-center">
                <button class="sc-btn-primary" @click="showAdd = true">+ {{ t('children.addChild') }}</button>
                <NuxtLink to="/admin/import" class="sc-btn-secondary">{{ t('children.importExcel') }}</NuxtLink>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ChildPreview v-if="preview" :child-id="preview" @close="preview = null" />

    <div v-if="showAdd" class="fixed inset-0 bg-black/40 overflow-y-auto p-4 z-50" @click.self="showAdd=false">
      <div class="sc-card p-6 w-full max-w-3xl mx-auto my-4">
        <h2 class="text-lg font-semibold mb-1">{{ t('children.addChild') }}</h2>
        <p class="sc-hint mb-4">{{ t('children.oneAtATime') }} <NuxtLink to="/admin/import" class="text-sc-orange-700">{{ t('children.importExcel') }}</NuxtLink>.</p>
        <AddChildForm :rooms="rooms" @saved="added" @close="showAdd=false" />
      </div>
    </div>

    <div v-if="showJoin" class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50" @click.self="closeJoin">
      <div class="sc-card sc-modal p-5 w-full max-w-md space-y-3">
        <h2 class="font-semibold">{{ t('student.joinFromBranch') }}</h2>
        <p class="sc-hint">{{ t('student.joinHint') }}</p>
        <p v-if="joinSent" class="sc-chip-success">✓ {{ t('student.requestSentFor', { name: joinSent }) }}</p>
        <p v-if="joinErr" class="sc-chip-danger">{{ joinErr }}</p>
        <div class="flex gap-2 items-end">
          <div class="flex-1">
            <label class="sc-label" for="sid">{{ t('student.id') }}</label>
            <input id="sid" v-model="join.studentId" class="sc-input tnum" placeholder="20260001" @keyup.enter="findStudent" />
          </div>
          <button class="sc-btn-secondary" :disabled="joinBusy || !join.studentId.trim()" @click="findStudent">{{ t('student.find') }}</button>
        </div>
        <template v-if="found">
          <div class="border border-sc-n200 rounded-md p-3 text-[13px]">
            <strong class="text-sc-n900">{{ found.full_name }}</strong>
            <span class="text-sc-n500"> · {{ t('student.atBranch', { branch: found.branch }) }}</span>
            <p v-if="found.here" class="text-sc-warning-700 mt-1">{{ t('student.alreadyHere') }}</p>
            <p v-else-if="found.pending" class="text-sc-warning-700 mt-1">{{ t('student.alreadyPending') }}</p>
            <p v-else-if="!found.active" class="text-sc-n500 mt-1">{{ t('student.inactive') }}</p>
          </div>
          <template v-if="!found.here && !found.pending">
            <div>
              <label class="sc-label" for="jc">{{ t('student.joinClass') }}</label>
              <select id="jc" v-model="join.classroomId" class="sc-input">
                <option value="">{{ t('common.chooseOne') }}</option>
                <ClassOptions :rooms="rooms" />
              </select>
            </div>
            <div>
              <label class="sc-label" for="jn">{{ t('student.noteForSuper') }}</label>
              <input id="jn" v-model="join.note" class="sc-input" />
            </div>
          </template>
        </template>
        <div class="flex gap-2 justify-end">
          <button class="sc-btn-secondary" @click="closeJoin">{{ t('common.close') }}</button>
          <button v-if="found && !found.here && !found.pending" class="sc-btn-primary" :disabled="joinBusy || !join.classroomId" @click="sendJoin">{{ t('student.sendRequest') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
