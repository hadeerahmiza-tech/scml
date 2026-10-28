<script setup>
const { t, dateLocale } = useLang()
definePageMeta({ title: 'nav.people' })
const showInactive = ref(false); const q = ref('')
const { data: users, refresh } = await useFetch('/api/admin/users', {
  query: computed(() => ({ includeInactive: showInactive.value ? '1' : undefined, q: q.value || undefined })),
})
const { data: rooms } = await useFetch('/api/admin/classes')
const { centres, multi: multiBranch } = await useCentres()
const { user: me } = useAuth()
const iAmSuper = computed(() => me.value?.role === 'SUPER_ADMIN')
const toggleBusy = ref(null)
async function toggleActive(u) {
  toggleBusy.value = u.id
  try {
    await $fetch('/api/admin/users/status', { method: 'PUT', body: { id: u.id, active: u.status === 'SUSPENDED' } })
    await refresh()
  } finally { toggleBusy.value = null }
}
const { data: children } = await useFetch('/api/admin/children')
const showAdd = ref(false); const busy = ref(false); const err = ref(''); const ok = ref('')
const preview = ref(null)
const f = reactive({ full_name:'', email:'', phone:'', role:'TEACHER', classroomIds:[], childIds:[], relationship:'MOTHER' })

/**
 * Which branches a new person belongs to, settled here rather than left for later.
 * A teacher created without one could sign in and then saw an empty system, with nothing
 * to say why. A parent gets exactly one — their home branch — which only a super admin
 * moves afterwards.
 */
const fBranches = reactive({ ids: [], primary: '' })
const branchMissing = computed(() => !fBranches.ids.length)
const canPickBranch = computed(() => multiBranch.value || iAmSuper.value)
const showBranchPicker = computed(() => f.role !== 'PARENT' && canPickBranch.value)
const showHomePicker = computed(() => f.role === 'PARENT' && canPickBranch.value)
const homeBranch = computed({
  get: () => fBranches.ids[0] ?? '',
  set: (v) => { fBranches.ids = v ? [Number(v)] : [] },
})
// Only the rooms at a branch they work at; picking a room elsewhere is not a real choice.
const roomsForBranches = computed(() => (rooms.value || [])
  .filter((r) => !fBranches.ids.length || fBranches.ids.includes(r.centre_id)))

// A new parent is linked only to children at their home branch, narrowed by class.
const linkRoom = ref('')
const linkable = computed(() => (children.value || [])
  .filter((c) => fBranches.ids.includes(c.centre_id))
  .filter((c) => !linkRoom.value || String(c.classroom_id) === String(linkRoom.value)))

// A single-branch admin (not super) is never asked: there is only one answer, so fill it in.
watchEffect(() => {
  if (!iAmSuper.value && !multiBranch.value && centres.value.length === 1)
    fBranches.ids = [centres.value[0].id]
})
// A parent has one home branch, so switching to Parent keeps only the first one chosen.
watch(() => f.role, () => { if (f.role === 'PARENT') { fBranches.ids = fBranches.ids.slice(0, 1); fBranches.primary = '' } })
watch(() => [...fBranches.ids], () => {
  f.classroomIds = f.classroomIds.filter((id) => roomsForBranches.value.some((r) => r.id === id))
  f.childIds = f.childIds.filter((id) => (children.value || []).some((c) => c.id === id && fBranches.ids.includes(c.centre_id)))
  linkRoom.value = ''
  if (!fBranches.ids.includes(fBranches.primary)) fBranches.primary = ''
})

async function save() {
  err.value=''; ok.value=''; busy.value=true
  try {
    const body = { ...f }
    body.centreIds = fBranches.ids
    if (fBranches.primary) body.primaryCentreId = fBranches.primary
    const r = await $fetch('/api/admin/users', { method:'POST', body })
    ok.value = t('people.addedWithPassword', { name: f.full_name, password: r.starting_password })
    Object.assign(f, { full_name:'', email:'', phone:'', classroomIds:[], childIds:[] })
    fBranches.ids = []; fBranches.primary = ''
    showAdd.value = false; await refresh()
  } catch(e){ err.value = e?.data?.message || t('cp.couldNotAdd') }
  finally { busy.value=false }
}
const roleFilter = ref(''); const classroomFilter = ref(''); const branchFilter = ref('')
const nameSortDir = ref(1)
function toggleNameSort() { nameSortDir.value *= -1 }
function byName(list) {
  return [...list].sort((a, b) => a.full_name.toLowerCase() < b.full_name.toLowerCase() ? -nameSortDir.value : nameSortDir.value)
}
const inBranch = (u) => !branchFilter.value || (u.centres || []).includes(branchFilter.value)
// The class filter offers only the rooms of the branch filtered to, if any.
const branchFilterIds = computed(() => centres.value.filter((c) => c.name === branchFilter.value).map((c) => c.id))
watch(branchFilter, () => {
  if (branchFilterIds.value.length && !(rooms.value || []).some((r) => String(r.id) === String(classroomFilter.value) && branchFilterIds.value.includes(r.centre_id)))
    classroomFilter.value = ''
})
const staff = computed(() => byName((users.value || [])
  .filter(u => u.role !== 'PARENT')
  .filter(u => !roleFilter.value || u.role === roleFilter.value)
  .filter(inBranch)))
const parents = computed(() => byName((users.value || [])
  .filter(u => u.role === 'PARENT')
  .filter(u => !classroomFilter.value || (u.classroom_ids || []).includes(Number(classroomFilter.value)))
  .filter(inBranch)))
const tab = ref('staff')

// Parents recorded against a child but with no account — the gap left when a child is
// registered without an email for that parent.
const { data: noLogin, refresh: refreshNoLogin } = await useFetch('/api/admin/guardians-no-login')
const emailDraft = reactive({})
const loginBusy = ref(null)
async function createLogin(g) {
  loginBusy.value = g.id
  err.value = ''; ok.value = ''
  try {
    const r = await $fetch('/api/admin/child-guardian/create-login', {
      method: 'POST', body: { id: g.id, email: emailDraft[g.id] || g.email || '' },
    })
    ok.value = r.linked
      ? t('people.loginLinked', { name: g.name, email: r.email })
      : t('people.loginCreated', { name: g.name, password: r.starting_password })
    delete emailDraft[g.id]
    await Promise.all([refreshNoLogin(), refresh()])
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotCreateLogin') }
  finally { loginBusy.value = null }
}

/**
 * One modal for a person: their details, the branches they work at, whether they oversee
 * the group, and — last and clearly separated — erasing them.
 *
 * Until now there was no way to correct a name or email at all, which is what made a
 * wrongly registered person unfixable.
 */
const editing = ref(null)
const ef = reactive({ id: 0, full_name: '', nickname: '', email: '', phone: '', role: '' })
const efBranches = reactive({ ids: [], primary: '' })
const efHome = computed({
  get: () => efBranches.ids[0] ?? '',
  set: (v) => { efBranches.ids = v ? [Number(v)] : []; efBranches.primary = v ? Number(v) : '' },
})
const editBusy = ref(false)
const editErr = ref('')

async function openEdit(u) {
  editing.value = u
  editErr.value = ''
  Object.assign(ef, {
    id: u.id, full_name: u.full_name || '', nickname: u.nickname || '',
    email: u.email || '', phone: u.phone || '', role: u.role,
  })
  // The list carries branch names; the editor needs their ids. A parent's is their home.
  const names = u.role === 'PARENT' ? [u.home_branch].filter(Boolean) : (u.centres || [])
  const mine = centres.value.filter((c) => names.includes(c.name))
  efBranches.ids = mine.map((c) => c.id)
  efBranches.primary = mine[0]?.id ?? ''
}

async function saveEdit() {
  editErr.value = ''; editBusy.value = true
  try {
    const body = {
      id: ef.id, full_name: ef.full_name, nickname: ef.nickname,
      email: ef.email, phone: ef.phone,
      ...(ef.role !== editing.value.role ? { role: ef.role } : {}),
    }
    await $fetch('/api/admin/users/profile', { method: 'PUT', body })

    // A person's branches are a super admin's to change.
    if (iAmSuper.value && efBranches.ids.length) {
      await $fetch('/api/admin/users/centres', {
        method: 'PUT',
        body: { id: ef.id, centreIds: efBranches.ids, primaryCentreId: efBranches.primary || undefined },
      })
    }
    ok.value = t('people.saved'); editing.value = null
    await refresh()
  } catch (e) { editErr.value = e?.data?.message || t('people.couldNotSave') }
  finally { editBusy.value = false }
}

async function toggleSuperAdmin(u) {
  const grant = u.role !== 'SUPER_ADMIN'
  const msg = grant
    ? t('people.makeSuperAdminConfirm', { name: u.full_name })
    : t('people.withdrawSuperAdminConfirm', { name: u.full_name })
  if (!confirm(msg)) return
  editBusy.value = true
  try {
    await $fetch('/api/admin/users/super-admin', { method: 'PUT', body: { id: u.id, grant } })
    editing.value = null; ok.value = t('people.saved')
    await refresh()
  } catch (e) { editErr.value = e?.data?.message || t('people.couldNotSave') }
  finally { editBusy.value = false }
}

/** { entity, id, name } while the removal confirmation is open. */
const removing = ref(null)
async function onRemoved(name) {
  removing.value = null; editing.value = null
  ok.value = t('removal.removed', { name })
  await Promise.all([refresh(), refreshNoLogin()])
}

const resetBusy = ref(null)
async function quickReset(u) {
  if (!confirm(t('pp.resetConfirm', { name: u.full_name }))) return
  resetBusy.value = u.id
  try {
    const r = await $fetch('/api/admin/users/reset-password', { method: 'POST', body: { id: u.id } })
    alert(t('pp.resetDone', { password: r.starting_password }))
    await refresh()
  } finally { resetBusy.value = null }
}
</script>
<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('people.title') }}</h1>
      <div class="ml-auto flex gap-2">
        <button class="sc-btn-primary" @click="showAdd = true">+ {{ t('people.addPerson') }}</button>
        <NuxtLink to="/admin/import" class="sc-btn-secondary">↥ {{ t('people.importStaff') }}</NuxtLink>
        <a href="/api/admin/export?report=staff" class="sc-btn-secondary">↧ {{ t('children.exportBtn') }}</a>
      </div>
    </div>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <ParentPreview v-if="preview" :user-id="preview" @close="preview = null" />

    <div v-if="showAdd" class="fixed inset-0 bg-black/40 overflow-y-auto p-4 z-50" @click.self="showAdd=false">
      <div class="sc-card p-6 w-full max-w-2xl mx-auto my-4 space-y-3">
        <h2 class="text-lg font-semibold">{{ t('people.addPerson') }}</h2>
        <p class="sc-hint">{{ t('people.onePersonHint') }} <NuxtLink to="/admin/import" class="text-sc-orange-700">{{ t('nav.import') }}</NuxtLink>.</p>
        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label class="sc-label" for="ro">{{ t('people.role') }}</label>
            <select id="ro" v-model="f.role" class="sc-input">
              <option value="TEACHER">{{ t('people.roleTeacher') }}</option>
              <option value="ADMIN">{{ t('people.roleAdmin') }}</option>
              <option value="PARENT">{{ t('people.roleParent') }}</option>
            </select>
          </div>
          <div><label class="sc-label" for="fn">{{ t('common.name') }}</label><input id="fn" v-model="f.full_name" class="sc-input" /></div>
          <div><label class="sc-label" for="em">{{ t('people.theirLogin') }}</label><input id="em" v-model="f.email" type="email" class="sc-input" /></div>
          <div><label class="sc-label" for="ph">{{ t('common.phone') }}</label><input id="ph" v-model="f.phone" class="sc-input tnum" /></div>
        </div>

        <!-- Which branch, settled with the role. A parent has none of their own. -->
        <fieldset v-if="showBranchPicker" class="border-t border-sc-n200 pt-3">
          <legend class="sc-label">{{ t('people.branchesWorkedAt') }} *</legend>
          <p class="sc-hint mb-2">{{ t('people.branchesHint') }}</p>
          <div class="flex flex-wrap gap-2 mb-2">
            <label v-for="c in centres" :key="c.id"
                   class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
                   :class="fBranches.ids.includes(c.id) ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
              <input type="checkbox" :value="c.id" v-model="fBranches.ids" class="hidden" />{{ c.name }}
            </label>
          </div>
          <div v-if="fBranches.ids.length > 1">
            <label class="sc-label" for="f-pb">{{ t('people.primaryBranch') }}</label>
            <select id="f-pb" v-model="fBranches.primary" class="sc-input w-full sm:w-56">
              <option value="">{{ centres.find(x => x.id === fBranches.ids[0])?.name }}</option>
              <option v-for="c in centres.filter(x => fBranches.ids.includes(x.id))" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
            <p class="sc-hint mt-1">{{ t('people.primaryBranchHint') }}</p>
          </div>
          <p v-if="branchMissing" class="sc-hint mt-1 text-sc-danger-700">{{ t('people.branchPickOne') }}</p>
        </fieldset>
        <div v-else-if="showHomePicker" class="border-t border-sc-n200 pt-3">
          <label class="sc-label" for="f-home">{{ t('people.homeBranch') }} *</label>
          <select id="f-home" v-model="homeBranch" class="sc-input w-full sm:w-64">
            <option value="" disabled>{{ t('centres.chooseBranch') }}</option>
            <option v-for="c in centres" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <p class="sc-hint mt-1">{{ t('people.homeBranchHint') }}</p>
        </div>
        <p v-else-if="f.role === 'PARENT'" class="sc-hint border-t border-sc-n200 pt-3">{{ t('people.homeBranchHint') }}</p>

        <div v-if="f.role !== 'PARENT'">
          <span class="sc-label">{{ t('people.classroomsTaught') }}</span>
          <div class="flex flex-wrap gap-2">
            <label v-for="r in roomsForBranches" :key="r.id" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
                   :class="f.classroomIds.includes(r.id) ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
              <input type="checkbox" :value="r.id" v-model="f.classroomIds" class="hidden" />{{ multiBranch ? `${r.name} — ${r.branch}` : r.name }}
            </label>
            <p v-if="!roomsForBranches.length" class="sc-hint">{{ branchMissing ? t('people.branchPickOne') : t('people.noRoomsAtBranch') }}</p>
          </div>
        </div>

        <div v-else>
          <span class="sc-label">{{ t('people.linkChildren') }}</span>
          <p v-if="branchMissing" class="sc-hint">{{ t('people.linkChooseHome') }}</p>
          <template v-else>
            <select v-model="linkRoom" class="sc-input h-9 w-full sm:w-56 mb-2" :aria-label="t('common.classroom')">
              <option value="">{{ t('common.allClassrooms') }}</option>
              <ClassOptions :rooms="rooms" :centre-ids="fBranches.ids" />
            </select>
            <div class="flex flex-wrap gap-2 max-h-40 overflow-y-auto">
              <label v-for="c in linkable" :key="c.id" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
                     :class="f.childIds.includes(c.id) ? 'bg-sc-honey-100 border-sc-honey text-sc-warning-700' : 'border-sc-n300'">
                <input type="checkbox" :value="c.id" v-model="f.childIds" class="hidden" />{{ c.full_name }}
              </label>
              <p v-if="!linkable.length" class="sc-hint">{{ linkRoom ? t('people.noChildrenInClass') : t('people.noChildrenAtBranch') }}</p>
            </div>
          </template>
          <!-- Allowed, but never silently: a parent with nobody linked has no branch. -->
          <p v-if="!f.childIds.length" class="sc-hint mt-2 text-sc-warning-700">⚠ {{ t('people.parentNoChild') }}</p>
        </div>

        <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
          <button class="sc-btn-secondary" @click="showAdd=false">{{ t('common.cancel') }}</button>
          <button class="sc-btn-primary" :disabled="busy || !f.full_name || !f.email || branchMissing" @click="save">{{ busy ? t('common.saving') : t('people.addPerson') }}</button>
        </div>
      </div>
    </div>

    <div class="flex items-center gap-3 border-b border-sc-n200 flex-wrap">
      <button v-for="t in [['staff', t('people.staff'), staff.length], ['parents', t('people.parents'), parents.length], ['nologin', t('people.noLogin'), noLogin?.length || 0]]" :key="t[0]"
        class="px-4 py-2 text-sm border-b-2 -mb-px"
        :class="tab===t[0] ? 'border-sc-orange text-sc-orange-700 font-medium' : 'border-transparent text-sc-n500'"
        @click="tab=t[0]">
        {{ t[1] }} (<span :class="t[0]==='nologin' && t[2] ? 'text-sc-danger-700 font-semibold' : ''">{{ t[2] }}</span>)
      </button>
      <input v-if="tab!=='nologin'" v-model="q" class="sc-input h-8 w-48 ml-2 mb-2" :placeholder="t('people.searchPlaceholder')" />
      <select v-if="tab==='staff'" v-model="roleFilter" class="sc-input h-8 w-32 mb-2">
        <option value="">{{ t('people.allRoles') }}</option>
        <option value="TEACHER">{{ t('people.roleTeacher') }}</option>
        <option value="ADMIN">{{ t('people.roleAdmin') }}</option>
      </select>
      <select v-else-if="tab==='parents'" v-model="classroomFilter" class="sc-input h-8 w-44 mb-2" :aria-label="t('common.classroom')">
        <option value="">{{ t('common.allClassrooms') }}</option>
        <ClassOptions :rooms="rooms" :centre-ids="branchFilterIds" />
      </select>
      <select v-if="multiBranch && tab!=='nologin'" v-model="branchFilter" class="sc-input h-8 w-44 mb-2"
              :aria-label="t('people.branches')">
        <option value="">{{ t('people.allBranches') }}</option>
        <option v-for="c in centres" :key="c.id" :value="c.name">{{ c.name }}</option>
      </select>
      <label v-if="tab!=='nologin'" class="ml-auto mb-2 flex items-center gap-1.5 text-[13px] text-sc-n500 cursor-pointer">
        <input type="checkbox" v-model="showInactive" class="w-4 h-4" /> Show inactive
      </label>
    </div>

    <template v-if="tab==='nologin'">
      <p class="sc-hint">{{ t('people.noLoginHint') }}</p>
      <div class="sc-card overflow-x-auto">
        <table class="sc-table">
          <thead><tr>
            <th>{{ t('common.name') }}</th><th>{{ t('common.child') }}</th><th>{{ t('common.phone') }}</th>
            <th>{{ t('people.theirLogin') }}</th><th></th>
          </tr></thead>
          <tbody>
            <tr v-for="g in noLogin" :key="g.id">
              <td class="font-medium text-sc-n900">
                {{ g.name }}
                <span class="text-[12px] text-sc-n500 font-normal">({{ g.relationship.charAt(0) + g.relationship.slice(1).toLowerCase() }})</span>
                <span v-if="g.is_primary" class="sc-chip-honey ml-1">{{ t('cp.mainContact') }}</span>
              </td>
              <td>
                {{ g.child }}
                <span v-if="g.classroom" class="text-[12px] text-sc-n500">· {{ g.classroom }}</span>
              </td>
              <td class="tnum text-sc-n500">{{ g.phone || '—' }}</td>
              <td>
                <input v-model="emailDraft[g.id]" :placeholder="g.email || t('people.emailPlaceholder')" type="email"
                       class="sc-input h-8 text-[13px] w-56" />
              </td>
              <td class="text-right">
                <button class="sc-btn-primary h-8 text-[12px] px-2" :disabled="loginBusy===g.id || !(emailDraft[g.id] || g.email)"
                        @click="createLogin(g)">{{ loginBusy===g.id ? t('common.saving') : t('people.createLogin') }}</button>
              </td>
            </tr>
            <tr v-if="!noLogin?.length">
              <td colspan="5" class="text-center py-10 text-sc-n500">{{ t('people.noLoginNone') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <div v-else class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead><tr>
          <th class="cursor-pointer select-none" @click="toggleNameSort">{{ t('common.name') }} <span>{{ nameSortDir===1 ? '▲' : '▼' }}</span></th>
          <th>{{ t('common.email') }}</th><th>{{ t('common.phone') }}</th><th>{{ t('people.role') }}</th><th>{{ t('common.status') }}</th>
          <th v-if="multiBranch">{{ t('people.branches') }}</th>
          <th>{{ t('people.classrooms') }}</th><th>{{ t('people.access') }}</th><th></th>
        </tr></thead>
        <tbody>
          <tr v-for="u in (tab==='staff' ? staff : parents)" :key="u.id">
            <td class="font-medium text-sc-n900">
              {{ u.full_name }}
              <span v-if="u.nickname" class="text-[12px] text-sc-n500 font-normal">"{{ u.nickname }}"</span>
              <span v-if="u.role === 'PARENT' ? !u.children_count : !(u.centres || []).length"
                    class="sc-chip-warning ml-1 font-normal"
                    :title="u.role === 'PARENT' ? t('people.parentNoChild') : t('people.branchesAtLeastOne')">
                {{ u.role === 'PARENT' ? t('people.noChildLinked') : t('people.noBranch') }}
              </span>
            </td>
            <td class="text-sc-n500">{{ u.email }}</td>
            <td class="tnum text-sc-n500">{{ u.phone || '—' }}</td>
            <td><span class="sc-chip-neutral">{{ t('roleName.' + u.role) }}</span></td>
            <td><span :class="u.status==='ACTIVE' ? 'sc-chip-success' : u.status==='PENDING' ? 'sc-chip-warning' : 'sc-chip-danger'">{{ u.status.toLowerCase() }}</span></td>
            <td v-if="multiBranch" class="text-[12px] text-sc-n500">{{ (u.centres || []).join(', ') || '—' }}</td>
            <td>{{ u.classrooms.join(', ') || '—' }}</td>
            <td>
              <template v-if="!u.has_password">
                <span class="sc-chip-danger">{{ t('people.noPassword') }}</span>
                <button class="text-[12px] text-sc-danger-700 ml-1" :disabled="resetBusy===u.id" @click="quickReset(u)">{{ t('people.fixNow') }}</button>
              </template>
              <span v-else-if="u.must_change_pw" class="sc-chip-warning">{{ t('people.invitationPending') }}</span>
              <span v-else-if="u.last_login_at" class="text-[12px] text-sc-n500">{{ t('people.lastIn') }} {{ new Date(u.last_login_at).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
              <span v-else class="text-[12px] text-sc-n500">{{ t('people.neverSignedIn') }}</span>
            </td>
            <td class="text-right whitespace-nowrap">
              <button class="sc-btn-ghost h-8 px-2 text-[12px]" :disabled="toggleBusy === u.id"
                      :class="u.status === 'SUSPENDED' ? 'text-sc-success-700' : 'text-sc-danger-700'"
                      @click="toggleActive(u)">{{ u.status === 'SUSPENDED' ? t('feePlans.activate') : t('feePlans.deactivate') }}</button>
              <button class="sc-btn-ghost h-8 px-2 text-[12px]" @click="openEdit(u)">{{ t('people.editDetails') }}</button>
              <button class="sc-btn-ghost h-8 w-8 px-0" :title="`View ${u.full_name}`"
                      :aria-label="`View ${u.full_name}`" @click="preview = u.id"><IconView /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  
    <!-- Everything about one person in one place: details, branches, oversight, removal -->
    <div v-if="editing" class="fixed inset-0 bg-black/40 overflow-y-auto p-4 z-50" @click.self="editing = null">
      <div class="sc-card p-6 w-full max-w-2xl mx-auto my-4 space-y-4">
        <h2 class="text-lg font-semibold">{{ t('people.editDetailsTitle', { name: editing.full_name }) }}</h2>
        <p v-if="editErr" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ editErr }}</p>

        <div class="grid sm:grid-cols-2 gap-3">
          <div><label class="sc-label" for="ef-n">{{ t('common.name') }}</label><input id="ef-n" v-model="ef.full_name" class="sc-input" /></div>
          <div><label class="sc-label" for="ef-k">{{ t('people.nickname') }}</label><input id="ef-k" v-model="ef.nickname" class="sc-input" /></div>
          <div class="sm:col-span-2">
            <label class="sc-label" for="ef-e">{{ t('people.theirLogin') }}</label>
            <input id="ef-e" v-model="ef.email" type="email" class="sc-input" />
            <p v-if="ef.email !== editing.email" class="sc-hint mt-1 text-sc-warning-700">
              {{ t('people.emailIsLogin', { name: editing.full_name }) }}
            </p>
          </div>
          <div><label class="sc-label" for="ef-p">{{ t('common.phone') }}</label><input id="ef-p" v-model="ef.phone" class="sc-input tnum" /></div>
        </div>

        <div v-if="editing.role !== 'PARENT'">
          <label class="sc-label" for="ef-r">{{ t('people.role') }}</label>
          <select id="ef-r" v-model="ef.role" class="sc-input w-full sm:w-56" :disabled="editing.role === 'SUPER_ADMIN'">
            <option value="TEACHER">{{ t('people.roleTeacher') }}</option>
            <option value="ADMIN">{{ t('people.roleAdmin') }}</option>
            <option v-if="editing.role === 'SUPER_ADMIN'" value="SUPER_ADMIN">{{ t('people.superAdmin') }}</option>
          </select>
          <p class="sc-hint mt-1">{{ t('people.roleSwapHint') }}</p>
        </div>

        <!-- Branches. A parent has none of their own: theirs are their children's. -->
        <fieldset v-if="editing.role !== 'PARENT' && iAmSuper" class="border-t border-sc-n200 pt-3">
          <legend class="sc-label">{{ t('people.branchesWorkedAt') }}</legend>
          <p class="sc-hint mb-2">{{ t('people.branchesHint') }}</p>
          <div class="flex flex-wrap gap-2 mb-2">
            <label v-for="c in centres" :key="c.id"
                   class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
                   :class="efBranches.ids.includes(c.id) ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
              <input type="checkbox" :value="c.id" v-model="efBranches.ids" class="hidden" />{{ c.name }}
            </label>
          </div>
          <div v-if="efBranches.ids.length > 1">
            <label class="sc-label" for="ef-pb">{{ t('people.primaryBranch') }}</label>
            <select id="ef-pb" v-model="efBranches.primary" class="sc-input w-full sm:w-56">
              <option v-for="c in centres.filter(x => efBranches.ids.includes(x.id))" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
            <p class="sc-hint mt-1">{{ t('people.primaryBranchHint') }}</p>
          </div>
        </fieldset>
        <p v-else-if="editing.role !== 'PARENT' && multiBranch" class="sc-hint border-t border-sc-n200 pt-3">{{ t('people.branchesSuperOnly') }}</p>
        <div v-else-if="editing.role === 'PARENT' && iAmSuper" class="border-t border-sc-n200 pt-3">
          <label class="sc-label" for="ef-home">{{ t('people.homeBranch') }}</label>
          <select id="ef-home" v-model="efHome" class="sc-input w-full sm:w-64">
            <option v-for="c in centres" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <p class="sc-hint mt-1">{{ t('people.homeBranchEditHint') }}</p>
        </div>
        <p v-else-if="editing.role === 'PARENT'" class="sc-hint border-t border-sc-n200 pt-3">
          {{ t('people.homeBranch') }}: <strong>{{ editing.home_branch || '—' }}</strong> · {{ t('people.homeBranchSuperOnly') }}
        </p>

        <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
          <button class="sc-btn-secondary" @click="editing = null">{{ t('common.cancel') }}</button>
          <button class="sc-btn-primary" :disabled="editBusy || !ef.full_name.trim() || !ef.email.trim()" @click="saveEdit">
            {{ editBusy ? t('common.saving') : t('common.save') }}
          </button>
        </div>

        <!-- Deliberately last, and visually apart from everything above -->
        <div v-if="iAmSuper || editing.role !== 'SUPER_ADMIN'" class="border-t-2 border-dashed border-sc-n300 pt-3 space-y-2">
          <button v-if="iAmSuper && editing.role !== 'PARENT'" class="sc-btn-secondary h-9 text-[13px]"
                  :disabled="editBusy" @click="toggleSuperAdmin(editing)">
            {{ editing.role === 'SUPER_ADMIN' ? t('people.withdrawSuperAdmin') : t('people.makeSuperAdmin') }}
          </button>
          <div>
            <button class="sc-btn-ghost h-9 text-[13px] text-sc-danger-700"
                    @click="removing = { entity: 'user', id: editing.id, name: editing.full_name }">
              {{ t('removal.remove') }}
            </button>
            <p class="sc-hint">{{ t('removal.deactivateIsNormalUser') }}</p>
          </div>
        </div>
      </div>
    </div>

    <RemoveConfirm v-if="removing" :entity="removing.entity" :id="removing.id" :name="removing.name"
                   @close="removing = null" @removed="onRemoved(removing.name)"
                   @deactivate="removing = null" />
</div>
</template>
