<script setup>
const props = defineProps({ childId: Number })
const emit = defineEmits(['close'])
const { t: tt } = useLang()
const { data: c, pending, refresh } = await useFetch('/api/staff/child-detail', { query: { id: props.childId } })

/**
 * Move a child to a different classroom, including one at another branch. Only
 * classroom assignments change going forward — their attendance, invoices and incident
 * history stay at the branch they actually happened at.
 */
const { data: allRooms } = await useFetch('/api/admin/classes')
const { multi: multiBranch } = await useCentres()
const transferring = ref(false)
const transferTo = ref('')
const transferBusy = ref(false)
const transferErr = ref('')
const roomLabel = (r) => (multiBranch.value ? `${r.name} — ${r.branch}` : r.name)

async function transferChild() {
  if (!transferTo.value) return
  transferErr.value = ''; transferBusy.value = true
  try {
    await $fetch('/api/admin/children/transfer', { method: 'POST', body: { id: props.childId, classroomId: transferTo.value } })
    transferring.value = false; transferTo.value = ''
    await refresh()
  } catch (e) { transferErr.value = e?.data?.message || 'Could not move this child.' }
  finally { transferBusy.value = false }
}
const { user } = useAuth()
// A super admin is an admin everywhere — this gates every admin action in this drawer
// (editing, deactivating, removing, transferring), and excluding them here would have
// quietly denied the group's own owner all of it.
const isAdmin = computed(() => ['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role))
// Moving a child to another branch is a super admin's call; a branch admin moves them
// between classrooms at their own branch.
const isSuperAdmin = computed(() => user.value?.role === 'SUPER_ADMIN')
const moveRooms = computed(() => (allRooms.value || [])
  .filter((r) => isSuperAdmin.value || r.centre_id === c.value?.centre_id))
const { data: settings } = await useFetch('/api/admin/settings').catch(() => ({ data: ref(null) }))
const photosOn = computed(() => settings.value?.photos_enabled !== false)
const adding = ref(false); const busy = ref(false); const err = ref('')
const np = reactive({ name:'', relationship:'GRANDPARENT', phone:'', ic_number:'', nfc_uid:'', note:'' })
const MAX = 3

async function addPickup() {
  err.value=''; busy.value=true
  try {
    await $fetch('/api/admin/pickups', { method:'POST', body:{ childId: props.childId, ...np } })
    Object.assign(np, { name:'', phone:'', ic_number:'', nfc_uid:'', note:'' })
    adding.value = false
    await refresh()
  } catch(e){ err.value = e?.data?.message || 'Could not add.' }
  finally { busy.value=false }
}

const editingGuardianId = ref(null)
const gf = reactive({ name:'', relationship:'MOTHER', phone:'', email:'', ic_number:'' })
const guardianEditBusy = ref(false); const guardianEditErr = ref('')
function openGuardianEdit(g) {
  editingGuardianId.value = g.id
  Object.assign(gf, { name: g.name, relationship: g.relationship, phone: g.phone || '', email: g.email || '', ic_number: '' })
  guardianEditErr.value = ''
}
async function saveGuardian(makePrimary = false) {
  guardianEditErr.value = ''; guardianEditBusy.value = true
  try {
    await $fetch('/api/admin/child-guardian/update', { method:'PUT', body:{ id: editingGuardianId.value, ...gf, is_primary: makePrimary } })
    editingGuardianId.value = null
    await refresh()
  } catch(e){ guardianEditErr.value = e?.data?.message || 'Could not save.' }
  finally { guardianEditBusy.value = false }
}

const loginBusy = ref(null)
async function createGuardianLogin(g) {
  const email = g.email || prompt(`Email for ${g.name}? This becomes their sign-in name.`)
  if (!email?.trim()) return
  loginBusy.value = g.id
  try {
    const r = await $fetch('/api/admin/child-guardian/create-login', { method: 'POST', body: { id: g.id, email } })
    alert(r.linked
      ? `${g.name} was linked to the existing account for ${r.email}.`
      : `Login created for ${g.name} (${r.email}). Starting password: ${r.starting_password}`)
    await refresh()
  } catch (e) { alert(e?.data?.message || 'Could not create the login.') }
  finally { loginBusy.value = null }
}

const primaryBusy = ref(null)
async function setPrimary(g) {
  primaryBusy.value = g.id
  try {
    await $fetch('/api/admin/child-guardian/update', { method:'PUT', body:{ id: g.id, name: g.name, relationship: g.relationship, phone: g.phone, email: g.email, is_primary: true } })
    await refresh()
  } finally { primaryBusy.value = null }
}

const addingGuardian = ref(false)
const ngf = reactive({ name:'', relationship:'MOTHER', phone:'', email:'', ic_number:'', is_primary:false })
const addGuardianBusy = ref(false); const addGuardianErr = ref('')
async function addGuardian() {
  addGuardianErr.value = ''; addGuardianBusy.value = true
  try {
    await $fetch('/api/admin/child-guardian/create', { method:'POST', body:{ childId: props.childId, ...ngf } })
    Object.assign(ngf, { name:'', phone:'', email:'', ic_number:'', is_primary:false })
    addingGuardian.value = false
    await refresh()
  } catch(e){ addGuardianErr.value = e?.data?.message || 'Could not add.' }
  finally { addGuardianBusy.value = false }
}

const editingInfo = ref(false)
const infoForm = reactive({
  full_name:'', nickname:'', dob:'', gender:'FEMALE', allergies:'', medical_notes:'', dietary_notes:'',
  blood_type:'', school_name:'', school_session:'', transport_mode:'', address:'', photo_consent:true,
})
const infoBusy = ref(false); const infoErr = ref('')
function openInfoEdit() {
  Object.assign(infoForm, {
    full_name: c.value.full_name, nickname: c.value.nickname || '', dob: c.value.dob ? new Date(c.value.dob).toISOString().slice(0,10) : '',
    gender: c.value.gender, allergies: c.value.allergies || '', medical_notes: c.value.medical_notes || '',
    dietary_notes: c.value.dietary_notes || '', blood_type: c.value.blood_type || '', school_name: c.value.school_name || '',
    school_session: c.value.school_session || '', transport_mode: c.value.transport_mode || '', address: c.value.address || '',
    photo_consent: !!c.value.photo_consent,
  })
  infoErr.value = ''; editingInfo.value = true
}
async function saveInfo() {
  infoErr.value = ''; infoBusy.value = true
  try {
    await $fetch('/api/admin/children/info', { method:'PUT', body:{ id: props.childId, ...infoForm } })
    editingInfo.value = false
    await refresh()
  } catch(e){ infoErr.value = e?.data?.message || 'Could not save.' }
  finally { infoBusy.value = false }
}

const linkingParent = ref(false)
const { data: allParents } = await useFetch('/api/admin/users', { query: { role: 'PARENT' } })
const parentSearch = ref('')
const newParentId = ref('')
const newRelationship = ref('MOTHER')
const guardianErr = ref('')
const guardianBusy = ref(false)
const filteredParents = computed(() => {
  const q = parentSearch.value.trim().toLowerCase()
  if (!q) return (allParents.value || []).slice(0, 20)
  return (allParents.value || []).filter(p =>
    p.full_name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q)
  ).slice(0, 20)
})

async function linkParent() {
  guardianErr.value = ''; guardianBusy.value = true
  try {
    await $fetch('/api/admin/child-guardian', {
      method: 'POST',
      body: { childId: props.childId, parentId: Number(newParentId.value), relationship: newRelationship.value },
    })
    linkingParent.value = false; newParentId.value = ''; parentSearch.value = ''
    await refresh()
  } catch (e) { guardianErr.value = e?.data?.message || 'Could not link.' }
  finally { guardianBusy.value = false }
}

async function unlinkGuardian(g) {
  if (!g.user_id) return
  if (!confirm(`Unlink ${g.name} from ${c.value?.nickname || c.value?.full_name}?`)) return
  await $fetch(`/api/admin/child-guardian?childId=${props.childId}&parentId=${g.user_id}`, { method: 'DELETE' })
  await refresh()
}
const statusBusy = ref(false); const statusErr = ref('')
const showDeactivate = ref(false); const deactivateReason = ref('')
async function deactivateChild() {
  if (deactivateReason.value.trim().length < 3) return
  statusErr.value = ''; statusBusy.value = true
  try {
    await $fetch('/api/admin/children/status', { method: 'PUT', body: { id: props.childId, active: false, reason: deactivateReason.value } })
    showDeactivate.value = false; deactivateReason.value = ''
    await refresh()
  } catch (e) { statusErr.value = e?.data?.message || 'Could not deactivate.' }
  finally { statusBusy.value = false }
}
async function reactivateChild() {
  statusErr.value = ''; statusBusy.value = true
  try {
    await $fetch('/api/admin/children/status', { method: 'PUT', body: { id: props.childId, active: true } })
    await refresh()
  } catch (e) { statusErr.value = e?.data?.message || 'Could not reactivate.' }
  finally { statusBusy.value = false }
}
const removing = ref(false)
function childRemoved() {
  removing.value = false
  emit('close')          // the record no longer exists; the list refetches behind us
}

const photoBusy = ref(false); const photoErr = ref('')
const { prepare } = useImagePrep()
async function uploadPhoto(e) {
  const chosen = e.target.files?.[0]
  if (!chosen) return
  photoErr.value = ''; photoBusy.value = true
  try {
    const file = await prepare(chosen)
    const fd = new FormData()
    fd.append('childId', props.childId)
    fd.append('photo', file)
    await $fetch('/api/staff/child-photo', { method: 'POST', body: fd })
    await refresh()
  } catch (err) { photoErr.value = err?.data?.message || 'Could not upload the photo.' }
  finally { photoBusy.value = false; e.target.value = '' }
}

async function removePickup(id) {
  if (!confirm('Remove this person from the authorised list?')) return
  await $fetch('/api/admin/pickups', { method:'POST', body:{ childId: props.childId, remove: id } })
  await refresh()
}
const t = (x) => x ? new Date(x).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone:'Asia/Kuala_Lumpur' }) : '—'
const d = (x) => new Date(x).toLocaleDateString('en-GB', { timeZone:'Asia/Kuala_Lumpur' })
const careIcon = { MEAL:'🍽', NAP:'☾', NAPPY:'◻', TOILET:'◇', MILK:'◉', DRINK:'○', BATH:'≋', MEDICATION:'✚' }
</script>

<template>
  <div class="fixed inset-0 bg-black/40 z-50 flex justify-end" @click.self="emit('close')">
    <aside class="w-full max-w-lg bg-white h-full overflow-y-auto shadow-xl">
      <header class="sticky top-0 bg-white border-b border-sc-n200 px-5 py-3 flex items-center gap-3 z-10">
        <ChildAvatar :name="c ? childTopName(c) : ''" :file-id="c?.photo_file_id" :size="40" />
        <div class="min-w-0">
          <h2 class="font-semibold text-sc-n900 truncate">{{ c ? childTopName(c) : '' }}</h2>
          <p v-if="c && c.full_name !== childTopName(c)" class="text-[12px] text-sc-n500 truncate">{{ c.full_name }}</p>
          <p class="text-[12px] text-sc-n500">
            {{ c?.classroom || '(pending)' }}<template v-if="multiBranch && c?.branch"> · {{ c.branch }}</template> · {{ c?.age }}
            <button v-if="isAdmin && c?.status !== 'WITHDRAWN'" class="text-sc-orange-700 ml-1"
                    @click="transferring = !transferring">{{ transferring ? 'Cancel' : 'Move' }}</button>
          </p>
        </div>
        <span v-if="c?.status === 'WITHDRAWN'" class="sc-chip-danger">deactivated</span>
        <button class="sc-btn-secondary h-8 ml-auto" @click="emit('close')">Close</button>
      </header>

      <div v-if="transferring" class="px-5 py-3 border-b border-sc-n200 bg-sc-n50 flex gap-2 items-end flex-wrap">
        <div class="flex-1 min-w-[200px]">
          <label class="sc-label" for="xfer-room">Move to classroom</label>
          <select id="xfer-room" v-model="transferTo" class="sc-input">
            <option value="">Choose…</option>
            <option v-for="r in moveRooms" :key="r.id" :value="r.id">{{ roomLabel(r) }}</option>
          </select>
          <p v-if="multiBranch && isSuperAdmin" class="sc-hint mt-1">Moving to a classroom at another branch moves the child there. Past attendance, invoices and incidents stay with the branch they happened at.</p>
        </div>
        <button class="sc-btn-primary h-9" :disabled="transferBusy || !transferTo" @click="transferChild">
          {{ transferBusy ? 'Moving…' : 'Confirm move' }}
        </button>
      </div>
      <p v-if="transferErr" class="px-5 py-2 text-[13px] text-sc-danger-700 bg-[#FCEAE7]">⚠ {{ transferErr }}</p>

      <div v-if="pending" class="p-5 text-sc-n500">Loading…</div>
      <div v-else-if="c" class="p-5 space-y-5">
        <p v-if="c.allergies" class="sc-chip-danger w-full justify-start">⚠ {{ tt('children.allergyWarning') }} {{ c.allergies }}</p>

        <section class="flex items-center gap-4">
          <ChildAvatar :name="childTopName(c)" :file-id="c.photo_file_id" :size="72" />
          <div class="min-w-0">
            <h3 class="font-semibold text-sc-n900 mb-1">Profile photo</h3>
            <p v-if="!photosOn" class="sc-hint">Photo uploads are turned off for this centre.</p>
            <p v-else-if="!c.photo_consent" class="sc-hint">
              No photo consent on file — turn it on before adding a photo.
            </p>
            <template v-else>
              <label class="sc-btn-secondary h-8 cursor-pointer inline-flex">
                {{ photoBusy ? 'Uploading…' : c.photo_file_id ? 'Replace photo' : 'Add photo' }}
                <input type="file" accept="image/*" class="hidden" :disabled="photoBusy" @change="uploadPhoto" />
              </label>
              <p class="sc-hint mt-1">Location data is stripped automatically.</p>
            </template>
            <p v-if="photoErr" class="text-[13px] text-sc-danger-700 mt-1">⚠ {{ photoErr }}</p>
          </div>
        </section>

        <section>
          <h3 class="font-semibold text-sc-n900 mb-2">Who may collect {{ childTopName(c) }}</h3>
          <ul class="space-y-2">
            <li v-for="(g,i) in c.guardians" :key="'g'+i" class="border border-sc-n200 rounded-md p-2.5">
              <template v-if="editingGuardianId === g.id">
                <p v-if="guardianEditErr" class="text-[13px] text-sc-danger-700 mb-1">⚠ {{ guardianEditErr }}</p>
                <div class="grid grid-cols-2 gap-2 mb-2">
                  <div><label class="sc-label text-[12px]">Name</label><input v-model="gf.name" class="sc-input h-8 text-[13px]" /></div>
                  <div>
                    <label class="sc-label text-[12px]">Relationship</label>
                    <select v-model="gf.relationship" class="sc-input h-8 text-[13px]">
                      <option>MOTHER</option><option>FATHER</option><option>GRANDPARENT</option><option>GUARDIAN</option><option>OTHER</option>
                    </select>
                  </div>
                  <div><label class="sc-label text-[12px]">Phone</label><input v-model="gf.phone" class="sc-input h-8 tnum text-[13px]" /></div>
                  <div><label class="sc-label text-[12px]">Email</label><input v-model="gf.email" class="sc-input h-8 text-[13px]" /></div>
                  <div class="col-span-2"><label class="sc-label text-[12px]">IC number <span class="text-sc-n400">(leave blank to keep as is)</span></label><input v-model="gf.ic_number" class="sc-input h-8 tnum text-[13px]" /></div>
                </div>
                <div class="flex gap-2 flex-wrap">
                  <button class="sc-btn-secondary h-8 text-[12px] px-2" @click="editingGuardianId=null">Cancel</button>
                  <button v-if="!g.is_primary" class="sc-btn-ghost h-8 text-[12px] px-2" :disabled="guardianEditBusy" @click="saveGuardian(true)">Save &amp; set as primary</button>
                  <button class="sc-btn-primary h-8 text-[12px] px-2" :disabled="guardianEditBusy" @click="saveGuardian(false)">Save</button>
                </div>
              </template>
              <template v-else>
                <div class="flex items-center gap-2 flex-wrap">
                  <strong class="text-sc-n900">{{ g.name }}</strong>
                  <span class="sc-chip-neutral">{{ g.relationship.toLowerCase() }}</span>
                  <span v-if="g.is_primary" class="sc-chip-honey">main contact</span>
                  <span v-if="!g.can_pickup" class="sc-chip-danger">not allowed to collect</span>
                  <span v-if="isAdmin && !g.user_id" class="sc-chip-warning">no login</span>
                </div>
                <div v-if="g.phone" class="text-[13px] text-sc-n500 tnum mt-0.5">{{ g.phone }}</div>
                <div class="flex gap-2 mt-1">
                  <button v-if="isAdmin" class="text-[12px] text-sc-n500" @click="openGuardianEdit(g)">Edit</button>
                  <button v-if="isAdmin && !g.user_id" class="text-[12px] text-sc-orange-700" :disabled="loginBusy===g.id" @click="createGuardianLogin(g)">Create login</button>
                  <button v-if="isAdmin && !g.is_primary" class="text-[12px] text-sc-orange-700" :disabled="primaryBusy===g.id" @click="setPrimary(g)">Set as primary</button>
                  <button v-if="isAdmin && g.user_id" class="text-[12px] text-sc-danger-700" @click="unlinkGuardian(g)">Unlink</button>
                </div>
              </template>
            </li>
            <li v-for="p in c.pickups" :key="'p'+p.id" class="border border-sc-n200 rounded-md p-2.5">
              <div class="flex items-center gap-2 flex-wrap">
                <strong class="text-sc-n900">{{ p.name }}</strong>
                <span class="sc-chip-neutral">{{ p.relationship.toLowerCase() }}</span>
                <span class="sc-chip-info">authorised #{{ p.priority }}</span>
                <span v-if="p.has_card" class="sc-chip-success" title="Has an NFC card and can tap to collect">has card</span>
                <span v-if="!p.is_active" class="sc-chip-danger">suspended</span>
              </div>
              <div v-if="p.phone" class="text-[13px] text-sc-n500 tnum mt-0.5">{{ p.phone }}</div>
              <div v-if="p.note" class="text-[13px] text-sc-n700">{{ p.note }}</div>
              <button v-if="isAdmin" class="text-[12px] text-sc-danger-700 mt-1" @click="removePickup(p.id)">Remove</button>
            </li>
          </ul>
          <p v-if="!c.pickups.length" class="sc-hint mt-1">No extra authorised people. Only the guardians above may collect.</p>
          <p v-if="!c.can_see_contact" class="sc-hint mt-2">Phone numbers and ID numbers are only shown to admins.</p>

          <div v-if="isAdmin" class="mt-3">
            <p v-if="err" class="text-[13px] text-sc-danger-700 mb-2">⚠ {{ err }}</p>
            <button v-if="!adding && c.pickups.length < MAX" class="sc-btn-secondary h-9" @click="adding = true">
              + Add an authorised person ({{ c.pickups.length }}/{{ MAX }})
            </button>
            <p v-else-if="!adding" class="sc-hint">Maximum of {{ MAX }} authorised people. Remove one to add another.</p>

            <div v-if="adding" class="border border-sc-n200 rounded-md p-3 space-y-2">
              <div class="grid grid-cols-2 gap-2">
                <div><label class="sc-label" for="pn">Name</label><input id="pn" v-model="np.name" class="sc-input h-9" /></div>
                <div>
                  <label class="sc-label" for="pr">Relationship</label>
                  <select id="pr" v-model="np.relationship" class="sc-input h-9">
                    <option>GRANDPARENT</option><option>AUNT</option><option>UNCLE</option>
                    <option>SIBLING</option><option>DRIVER</option><option>NANNY</option><option>OTHER</option>
                  </select>
                </div>
                <div><label class="sc-label" for="pp">Phone</label><input id="pp" v-model="np.phone" class="sc-input h-9 tnum" /></div>
                <div><label class="sc-label" for="pi">IC number</label><input id="pi" v-model="np.ic_number" class="sc-input h-9 tnum" /></div>
              </div>
              <div>
                <label class="sc-label" for="pu">NFC card UID</label>
                <input id="pu" v-model="np.nfc_uid" class="sc-input h-9" placeholder="Optional — they tap this to collect" />
                <p class="sc-hint mt-1">With a card they tap at the door and the child is checked out automatically.</p>
              </div>
              <div><label class="sc-label" for="po">Note</label><input id="po" v-model="np.note" class="sc-input h-9" placeholder="e.g. Tuesdays and Thursdays only" /></div>
              <div class="flex gap-2 justify-end">
                <button class="sc-btn-secondary h-9" @click="adding = false">Cancel</button>
                <button class="sc-btn-primary h-9" :disabled="busy || !np.name || !np.phone" @click="addPickup">Add</button>
              </div>
            </div>
          </div>

          <div v-if="c.emergency.length" class="mt-3">
            <h4 class="text-[13px] font-semibold text-sc-n700 mb-1">Emergency contact</h4>
            <div v-for="(e,i) in c.emergency" :key="i" class="text-[13px]">
              {{ e.name }} ({{ e.relationship.toLowerCase() }}) <span v-if="e.phone" class="tnum text-sc-n500">· {{ e.phone }}</span>
            </div>
          </div>
        </section>

        <section v-if="isAdmin" class="border-t border-sc-n200 pt-4">
          <div class="flex items-center justify-between mb-2">
            <h3 class="font-semibold text-sc-n900">Add a parent or guardian</h3>
            <button v-if="!addingGuardian" class="sc-btn-ghost text-[13px] px-2 h-8" @click="addingGuardian = true">+ Add</button>
            <button v-else class="sc-btn-ghost text-[13px] px-2 h-8" @click="addingGuardian = false">Cancel</button>
          </div>
          <p class="sc-hint mb-2">For a new person without a parent account yet — e.g. a Mother or Father that wasn't entered when this child was registered.</p>

          <div v-if="addingGuardian" class="border border-sc-n200 rounded-md p-3 space-y-2">
            <p v-if="addGuardianErr" class="text-[13px] text-sc-danger-700">⚠ {{ addGuardianErr }}</p>
            <div class="grid sm:grid-cols-2 gap-2">
              <div><label class="sc-label text-[12px]">Name</label><input v-model="ngf.name" class="sc-input h-9 text-[13px]" /></div>
              <div>
                <label class="sc-label text-[12px]">Relationship</label>
                <select v-model="ngf.relationship" class="sc-input h-9 text-[13px]">
                  <option>MOTHER</option><option>FATHER</option><option>GRANDPARENT</option><option>GUARDIAN</option><option>OTHER</option>
                </select>
              </div>
              <div><label class="sc-label text-[12px]">Phone</label><input v-model="ngf.phone" class="sc-input h-9 tnum text-[13px]" /></div>
              <div><label class="sc-label text-[12px]">Email <span class="text-sc-n400">(optional — creates their login)</span></label><input v-model="ngf.email" type="email" class="sc-input h-9 text-[13px]" /></div>
              <div><label class="sc-label text-[12px]">IC number</label><input v-model="ngf.ic_number" class="sc-input h-9 tnum text-[13px]" /></div>
            </div>
            <label class="flex items-center gap-2 text-[13px]"><input type="checkbox" v-model="ngf.is_primary" class="w-4 h-4" /> Make this the primary contact</label>
            <div class="flex gap-2 justify-end">
              <button class="sc-btn-secondary h-9" @click="addingGuardian = false">Cancel</button>
              <button class="sc-btn-primary h-9" :disabled="addGuardianBusy || !ngf.name.trim() || !ngf.phone.trim()" @click="addGuardian">Add</button>
            </div>
          </div>
        </section>

        <section v-if="isAdmin" class="border-t border-sc-n200 pt-4">
          <div class="flex items-center justify-between mb-2">
            <h3 class="font-semibold text-sc-n900">Link an existing parent account</h3>
            <button v-if="!linkingParent" class="sc-btn-ghost text-[13px] px-2 h-8" @click="linkingParent = true">+ Link parent</button>
            <button v-else class="sc-btn-ghost text-[13px] px-2 h-8" @click="linkingParent = false">Cancel</button>
          </div>
          <p class="sc-hint mb-2">For a parent who already has an account (e.g. a second guardian). Separate from the "who may collect" list above.</p>

          <div v-if="linkingParent" class="border border-sc-n200 rounded-md p-3 space-y-2">
            <p v-if="guardianErr" class="text-[13px] text-sc-danger-700">⚠ {{ guardianErr }}</p>
            <div>
              <label class="sc-label" for="psearch">Search parent by name or email</label>
              <input id="psearch" v-model="parentSearch" class="sc-input h-9" placeholder="Start typing…" />
            </div>
            <div class="max-h-40 overflow-y-auto space-y-1">
              <label v-for="p in filteredParents" :key="p.id" class="flex items-center gap-2 p-1.5 rounded border cursor-pointer text-[13px]"
                     :class="newParentId === p.id ? 'bg-sc-honey-50 border-sc-honey' : 'border-sc-n200'">
                <input type="radio" :value="p.id" v-model="newParentId" class="w-4 h-4" />
                <span>{{ p.full_name }}</span>
                <span class="text-[12px] text-sc-n500 ml-auto">{{ p.email }}</span>
              </label>
              <p v-if="!filteredParents.length" class="text-[13px] text-sc-n500">No matching parent accounts.</p>
            </div>
            <div>
              <label class="sc-label" for="prel">Relationship</label>
              <select id="prel" v-model="newRelationship" class="sc-input h-9">
                <option value="MOTHER">Mother</option><option value="FATHER">Father</option>
                <option value="GUARDIAN">Guardian</option><option value="OTHER">Other</option>
              </select>
            </div>
            <div class="flex gap-2 justify-end">
              <button class="sc-btn-secondary h-9" @click="linkingParent = false">Cancel</button>
              <button class="sc-btn-primary h-9" :disabled="guardianBusy || !newParentId" @click="linkParent">Link</button>
            </div>
          </div>
        </section>

        <section>
          <h3 class="font-semibold text-sc-n900 mb-2">Recent days</h3>
          <div class="overflow-x-auto"><table class="sc-table">
            <thead><tr><th>Date</th><th>In</th><th>Out</th><th>Temp</th><th>Collected by</th></tr></thead>
            <tbody>
              <tr v-for="(a,i) in c.attendance" :key="i">
                <td class="tnum text-sc-n500">{{ d(a.date) }}</td>
                <td class="tnum">
                  {{ t(a.check_in_at) }}
                  <span v-if="a.check_in_method" class="sc-chip-neutral">{{ a.check_in_method }}</span>
                </td>
                <td class="tnum">{{ t(a.check_out_at) }}</td>
                <td class="tnum"><span :class="a.is_fever && 'sc-chip-danger'">{{ a.temperature ? a.temperature + '°' : '—' }}</span></td>
                <td class="text-[13px] text-sc-n700">{{ a.picked_up_by || (a.absent_reason ? 'absent — ' + a.absent_reason : '—') }}</td>
              </tr>
              <tr v-if="!c.attendance.length"><td colspan="5" class="text-center py-4 text-sc-n500">No attendance yet.</td></tr>
            </tbody>
          </table></div>
        </section>

        <section v-if="c.care.length">
          <h3 class="font-semibold text-sc-n900 mb-2">Care log</h3>
          <ul class="space-y-1">
            <li v-for="(l,i) in c.care" :key="i" class="text-[13px] flex gap-2">
              <span>{{ careIcon[l.type] }}</span>
              <span>{{ l.meal_slot ? l.meal_slot.replace('_',' ').toLowerCase() : l.type.toLowerCase() }}</span>
              <span v-if="l.intake" class="text-sc-n500">ate {{ l.intake.toLowerCase() }}</span>
              <span class="ml-auto text-sc-n500 tnum">{{ t(l.at) }}</span>
            </li>
          </ul>
        </section>

        <section v-if="c.openMemos.length">
          <h3 class="font-semibold text-sc-n900 mb-2">Notes from the family</h3>
          <div v-for="(m,i) in c.openMemos" :key="i" class="border-l-2 border-sc-orange pl-2 mb-2">
            <span class="sc-chip-honey">{{ m.type.replace('_',' ').toLowerCase() }}</span>
            <p class="text-[13px] text-sc-n700">{{ m.body }}</p>
          </div>
        </section>

        <section>
          <div class="flex items-center justify-between mb-2">
            <h3 class="font-semibold text-sc-n900">Details</h3>
            <button v-if="isAdmin && !editingInfo" class="sc-btn-ghost text-[13px] px-2 h-8" @click="openInfoEdit">Edit</button>
            <button v-else-if="isAdmin" class="sc-btn-ghost text-[13px] px-2 h-8" @click="editingInfo = false">Cancel</button>
          </div>

          <p v-if="infoErr" class="sc-chip-danger mb-2">{{ infoErr }}</p>

          <template v-if="!editingInfo">
            <dl class="text-[13px] space-y-1">
              <div v-if="c.mykid_no" class="flex justify-between"><dt class="text-sc-n500">MyKid</dt><dd class="tnum">{{ c.mykid_no }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">Born</dt><dd class="tnum">{{ d(c.dob) }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">Programme</dt><dd>{{ c.program || '—' }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">Enrolled</dt><dd class="tnum">{{ d(c.enrolled_on) }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">Photo consent</dt><dd>{{ c.photo_consent ? 'yes' : 'no' }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">NFC card</dt><dd>{{ c.has_card ? 'assigned' : 'none' }}</dd></div>
              <div v-if="c.blood_type" class="flex justify-between"><dt class="text-sc-n500">Blood type</dt><dd>{{ c.blood_type }}</dd></div>
              <div v-if="c.school_name" class="flex justify-between"><dt class="text-sc-n500">School</dt><dd>{{ c.school_name }}</dd></div>
              <div v-if="c.transport_mode" class="flex justify-between"><dt class="text-sc-n500">Transport</dt><dd>{{ c.transport_mode }}</dd></div>
            </dl>
            <p v-if="c.address" class="text-[13px] mt-2"><strong>Address:</strong> {{ c.address }}</p>
            <p v-if="c.medical_notes" class="text-[13px] mt-2"><strong>Medical:</strong> {{ c.medical_notes }}</p>
            <p v-if="c.dietary_notes" class="text-[13px]"><strong>Diet:</strong> {{ c.dietary_notes }}</p>
          </template>

          <div v-else class="space-y-2">
            <div class="grid sm:grid-cols-2 gap-2">
              <div><label class="sc-label text-[12px]">Full name</label><input v-model="infoForm.full_name" class="sc-input text-[13px] h-8" /></div>
              <div><label class="sc-label text-[12px]">Nickname</label><input v-model="infoForm.nickname" class="sc-input text-[13px] h-8" /></div>
            </div>
            <div class="grid sm:grid-cols-2 gap-2">
              <div><label class="sc-label text-[12px]">Date of birth</label><input v-model="infoForm.dob" type="date" class="sc-input text-[13px] h-8" /></div>
              <div>
                <label class="sc-label text-[12px]">Gender</label>
                <select v-model="infoForm.gender" class="sc-input text-[13px] h-8"><option value="FEMALE">Female</option><option value="MALE">Male</option></select>
              </div>
            </div>
            <div class="grid sm:grid-cols-2 gap-2">
              <div><label class="sc-label text-[12px]">Blood type</label><input v-model="infoForm.blood_type" class="sc-input text-[13px] h-8" /></div>
              <div><label class="sc-label text-[12px]">Allergies</label><input v-model="infoForm.allergies" class="sc-input text-[13px] h-8" /></div>
            </div>
            <div><label class="sc-label text-[12px]">Medical notes</label><input v-model="infoForm.medical_notes" class="sc-input text-[13px] h-8" /></div>
            <div><label class="sc-label text-[12px]">Dietary notes</label><input v-model="infoForm.dietary_notes" class="sc-input text-[13px] h-8" /></div>
            <div><label class="sc-label text-[12px]">Address</label><textarea v-model="infoForm.address" rows="2" class="sc-input text-[13px]" /></div>
            <div class="grid sm:grid-cols-2 gap-2">
              <div><label class="sc-label text-[12px]">School</label><input v-model="infoForm.school_name" class="sc-input text-[13px] h-8" /></div>
              <div><label class="sc-label text-[12px]">Transport</label><input v-model="infoForm.transport_mode" class="sc-input text-[13px] h-8" /></div>
            </div>
            <label class="flex items-center gap-2 text-[13px]"><input type="checkbox" v-model="infoForm.photo_consent" class="w-4 h-4" /> Parent consents to photographs</label>
            <div class="flex gap-2 justify-end pt-2 border-t border-sc-n100">
              <button class="sc-btn-secondary text-[13px] h-8 px-3" @click="editingInfo = false">Cancel</button>
              <button class="sc-btn-primary text-[13px] h-8 px-3" :disabled="infoBusy" @click="saveInfo">{{ infoBusy ? 'Saving…' : 'Save' }}</button>
            </div>
          </div>
        </section>

        <section v-if="isAdmin">
          <h3 class="font-semibold text-sc-n900 mb-2">Check-in card</h3>
          <NfcAssign target-type="CHILD" :target-id="props.childId" :has-card="c.has_card" @changed="refresh" />
        </section>

        <section v-if="isAdmin" class="border-t border-sc-n200 pt-4">
          <h3 class="font-semibold text-sc-n900 mb-2">Enrolment</h3>
          <p v-if="statusErr" class="text-[13px] text-sc-danger-700 mb-2">⚠ {{ statusErr }}</p>
          <template v-if="c.status === 'WITHDRAWN'">
            <p class="sc-hint mb-2">This child is deactivated — excluded from the roll, attendance and future billing.</p>
            <button class="sc-btn-secondary" :disabled="statusBusy" @click="reactivateChild">Reactivate child</button>
          </template>
          <template v-else>
            <button v-if="!showDeactivate" class="sc-btn-danger" @click="showDeactivate = true">Deactivate child</button>
            <div v-else class="border border-sc-n200 rounded-md p-3 space-y-2">
              <label class="sc-label" for="deact-reason">Reason</label>
              <input id="deact-reason" v-model="deactivateReason" class="sc-input" placeholder="e.g. withdrawn from the centre" />
              <div class="flex gap-2 justify-end">
                <button class="sc-btn-secondary" @click="showDeactivate = false; deactivateReason = ''">Cancel</button>
                <button class="sc-btn-danger" :disabled="statusBusy || deactivateReason.trim().length < 3" @click="deactivateChild">Confirm deactivate</button>
              </div>
            </div>
          </template>

          <!-- Erasing the record, kept well apart from ending an enrolment -->
          <div class="border-t-2 border-dashed border-sc-n300 mt-4 pt-3">
            <button class="sc-btn-ghost h-9 text-[13px] text-sc-danger-700" @click="removing = true">
              {{ tt('removal.remove') }}
            </button>
            <p class="sc-hint">{{ tt('removal.deactivateIsNormal') }}</p>
          </div>
        </section>
      </div>
    </aside>
  
    <RemoveConfirm v-if="removing" entity="child" :id="childId" :name="c?.full_name || ''"
                   @close="removing = false" @removed="childRemoved"
                   @deactivate="removing = false; showDeactivate = true" />
</div>
</template>
