<script setup>
const props = defineProps({ rooms: Array })
const emit = defineEmits(['saved', 'close'])
const f = reactive({
  full_name:'', nickname:'', mykid_no:'', dob:'', gender:'FEMALE', classroom_id:'',
  enrolled_on: new Date().toISOString().slice(0,10), photo_consent:true,
  allergies:'', medical_notes:'', dietary_notes:'', blood_type:'', nfc_uid:'', address:'',
  mother_name:'', mother_phone:'', mother_email:'', mother_ic:'',
  father_name:'', father_phone:'', father_email:'', father_ic:'',
  primary_parent:'MOTHER',
  emergency_name:'', emergency_phone:'', emergency_relationship:'',
})
/**
 * Which branch they are enrolling at. The child's branch is taken from the classroom on
 * the server, never from whoever is signed in, so this picker does not set it directly —
 * it narrows the rooms to one branch, which is what makes the choice explicit rather than
 * hidden inside a list of every room in the group.
 */
const { centres, multi: multiBranch } = await useCentres()
const branchId = ref('')
watchEffect(() => { if (!multiBranch.value && centres.value.length === 1) branchId.value = centres.value[0].id })
const roomsForBranch = computed(() => (props.rooms || [])
  .filter((r) => !branchId.value || r.centre_id === branchId.value))
// A room chosen before the branch changed may not be at the new one.
watch(branchId, () => {
  if (f.classroom_id && !roomsForBranch.value.some((r) => r.id === f.classroom_id)) f.classroom_id = ''
})

const motherFilled = computed(() => f.mother_name.trim() && f.mother_phone.trim())
const fatherFilled = computed(() => f.father_name.trim() && f.father_phone.trim())
const hasAParent = computed(() => motherFilled.value || fatherFilled.value)
// An email is what creates the parent's login — without one they are only a contact on file.
const missingEmail = computed(() =>
  (motherFilled.value && !f.mother_email.trim()) || (fatherFilled.value && !f.father_email.trim()))
// Keep the primary choice pointed at a parent that's actually filled in.
watchEffect(() => {
  if (f.primary_parent === 'MOTHER' && !motherFilled.value && fatherFilled.value) f.primary_parent = 'FATHER'
  if (f.primary_parent === 'FATHER' && !fatherFilled.value && motherFilled.value) f.primary_parent = 'MOTHER'
})
const busy = ref(false); const err = ref('')
const { t: tt } = useLang()

/**
 * A MyKid that belongs to a deactivated child used to be a dead end: the server refused
 * the registration and named a child who appears nowhere in the list. It now says the
 * record can be brought back, and this offers to do it rather than asking the office to
 * invent a different number.
 */
const reactivatable = ref(null)   // { kind, id, name } from the server's 409
const reactivating = ref(false)

async function save() {
  err.value = ''; reactivatable.value = null; busy.value = true
  try {
    const r = await $fetch('/api/admin/children', { method: 'POST', body: { ...f } })
    emit('saved', r)
  } catch (e) {
    // createError's payload sits under e.data; its own `data` is one level deeper.
    const offer = e?.data?.data ?? e?.data
    if (offer?.reactivatable) reactivatable.value = offer
    err.value = e?.data?.message || 'Could not save.'
  } finally { busy.value = false }
}

async function reactivate() {
  if (!reactivatable.value) return
  reactivating.value = true
  try {
    await $fetch('/api/admin/children/status', {
      method: 'PUT', body: { id: reactivatable.value.id, active: true },
    })
    // Hand the caller the child that is now live again, so it can be opened and corrected.
    emit('saved', { id: reactivatable.value.id, reactivated: true, name: reactivatable.value.name })
  } catch (e) { err.value = e?.data?.message || tt('reactivate.failed') }
  finally { reactivating.value = false }
}
</script>
<template>
  <div class="space-y-4">
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <div v-if="reactivatable" class="sc-card border-sc-warning-700 bg-sc-honey-100 p-3 space-y-2">
      <p class="text-[13px] text-sc-warning-700">{{ tt('reactivate.explain') }}</p>
      <button class="sc-btn-primary h-9" :disabled="reactivating" @click="reactivate">
        {{ reactivating ? tt('reactivate.working') : tt('reactivate.offer') }}
      </button>
    </div>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">Child</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="fn">Full name (required)</label><input id="fn" v-model="f.full_name" class="sc-input" /></div>
        <div><label class="sc-label" for="nn">Nickname</label><input id="nn" v-model="f.nickname" class="sc-input" placeholder="Defaults to the first name" /></div>
        <div><label class="sc-label" for="mk">MyKid (required)</label><input id="mk" v-model="f.mykid_no" class="sc-input tnum" placeholder="230814-14-0234" /></div>
        <div><label class="sc-label" for="db">Date of birth (required)</label><input id="db" v-model="f.dob" type="date" class="sc-input" /></div>
        <div>
          <label class="sc-label" for="gd">Gender</label>
          <select id="gd" v-model="f.gender" class="sc-input"><option value="FEMALE">Female</option><option value="MALE">Male</option></select>
        </div>
        <div v-if="multiBranch">
          <label class="sc-label" for="br">Branch (required)</label>
          <select id="br" v-model="branchId" class="sc-input">
            <option value="">Choose…</option>
            <option v-for="c in centres" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <p class="sc-hint mt-1">Which branch this child is enrolling at. It can be changed later by moving them to a classroom at another branch.</p>
        </div>
        <div>
          <label class="sc-label" for="cr">Classroom (required)</label>
          <select id="cr" v-model="f.classroom_id" class="sc-input" :disabled="multiBranch && !branchId">
            <option value="">{{ multiBranch && !branchId ? 'Choose a branch first…' : 'Choose…' }}</option>
            <option v-for="r in roomsForBranch" :key="r.id" :value="r.id">{{ r.name }} — {{ r.program }}</option>
          </select>
          <p class="sc-hint mt-1">The programme is taken from the classroom, and so is the branch.</p>
        </div>
        <div><label class="sc-label" for="en">Enrolment date</label><input id="en" v-model="f.enrolled_on" type="date" class="sc-input" /></div>
        <div><label class="sc-label" for="nf">NFC card UID</label><input id="nf" v-model="f.nfc_uid" class="sc-input" placeholder="Optional — can be tapped later" /></div>
      </div>
      <div>
        <label class="sc-label" for="ad">Home address</label>
        <textarea id="ad" v-model="f.address" rows="2" class="sc-input" placeholder="Street, city, postcode" />
      </div>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">Health</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="al">Allergies</label><input id="al" v-model="f.allergies" class="sc-input" placeholder="Peanut; Egg" /></div>
        <div><label class="sc-label" for="bl">Blood type</label><input id="bl" v-model="f.blood_type" class="sc-input" /></div>
        <div class="sm:col-span-2"><label class="sc-label" for="mn">Medical notes</label><input id="mn" v-model="f.medical_notes" class="sc-input" /></div>
        <div class="sm:col-span-2"><label class="sc-label" for="dn">Dietary notes</label><input id="dn" v-model="f.dietary_notes" class="sc-input" /></div>
      </div>
      <label class="flex items-center gap-2 text-[13px]"><input type="checkbox" v-model="f.photo_consent" /> Parent consents to photographs</label>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">Mother</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="mon">Name</label><input id="mon" v-model="f.mother_name" class="sc-input" /></div>
        <div><label class="sc-label" for="mop">Phone</label><input id="mop" v-model="f.mother_phone" class="sc-input tnum" /></div>
        <div>
          <label class="sc-label" for="moe">Email — becomes her login</label>
          <input id="moe" v-model="f.mother_email" type="email" class="sc-input" placeholder="her@email.com" />
        </div>
        <div><label class="sc-label" for="moi">IC number</label><input id="moi" v-model="f.mother_ic" class="sc-input tnum" /></div>
      </div>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">Father</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="fan">Name</label><input id="fan" v-model="f.father_name" class="sc-input" /></div>
        <div><label class="sc-label" for="fap">Phone</label><input id="fap" v-model="f.father_phone" class="sc-input tnum" /></div>
        <div>
          <label class="sc-label" for="fae">Email — becomes his login</label>
          <input id="fae" v-model="f.father_email" type="email" class="sc-input" placeholder="his@email.com" />
        </div>
        <div><label class="sc-label" for="fai">IC number</label><input id="fai" v-model="f.father_ic" class="sc-input tnum" /></div>
      </div>
    </fieldset>

    <p v-if="missingEmail" class="sc-card border-sc-warning-700 bg-sc-honey-100 text-sc-warning-700 p-3 text-[13px]">
      Without an email, that parent is saved as a contact but gets no login and cannot see their
      child in the app. You can add it later from the child's profile or People › No login yet.
    </p>

    <fieldset v-if="hasAParent" class="space-y-2">
      <legend class="font-semibold text-sc-n900 mb-1">Primary contact</legend>
      <p class="sc-hint">Who the centre contacts first, and who billing goes to.</p>
      <div class="flex gap-2">
        <label v-if="motherFilled" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
               :class="f.primary_parent==='MOTHER' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
          <input type="radio" value="MOTHER" v-model="f.primary_parent" class="hidden" />Mother
        </label>
        <label v-if="fatherFilled" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
               :class="f.primary_parent==='FATHER' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
          <input type="radio" value="FATHER" v-model="f.primary_parent" class="hidden" />Father
        </label>
      </div>
    </fieldset>
    <p v-else class="sc-hint">Fill in at least Mother's or Father's name and phone.</p>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">Emergency contact</legend>
      <div class="grid sm:grid-cols-3 gap-3">
        <div><label class="sc-label" for="en1">Name</label><input id="en1" v-model="f.emergency_name" class="sc-input" /></div>
        <div><label class="sc-label" for="ep">Phone</label><input id="ep" v-model="f.emergency_phone" class="sc-input tnum" /></div>
        <div><label class="sc-label" for="er">Relationship</label><input id="er" v-model="f.emergency_relationship" class="sc-input" /></div>
      </div>
    </fieldset>

    <div class="flex gap-2 justify-end pt-3 border-t border-sc-n200">
      <button class="sc-btn-secondary" @click="emit('close')">Cancel</button>
      <button class="sc-btn-primary" :disabled="busy || !hasAParent" @click="save">{{ busy ? 'Saving…' : 'Add child' }}</button>
    </div>
  </div>
</template>
