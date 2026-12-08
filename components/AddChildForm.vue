<script setup>
const props = defineProps({ rooms: Array })
const emit = defineEmits(['saved', 'close'])
const f = reactive({
  full_name:'', nickname:'', dob:'', gender:'FEMALE', classroom_id:'',
  enrolled_on: malaysiaToday(), photo_consent:true,
  allergies:'', medical_notes:'', dietary_notes:'', blood_type:'', nfc_uid:'', address:'',
  mother_name:'', mother_phone:'', mother_email:'',
  father_name:'', father_phone:'', father_email:'',
  guardian_name:'', guardian_phone:'', guardian_email:'', guardian_relationship:'GUARDIAN',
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
const guardianFilled = computed(() => f.guardian_name.trim() && f.guardian_phone.trim())
// Every child needs at least one parent or guardian: mother, father or another guardian.
const hasAParent = computed(() => motherFilled.value || fatherFilled.value || guardianFilled.value)
// An email is what creates the parent's login — without one they are only a contact on file.
const missingEmail = computed(() =>
  (motherFilled.value && !f.mother_email.trim()) || (fatherFilled.value && !f.father_email.trim())
  || (guardianFilled.value && !f.guardian_email.trim()))
const filledSlots = computed(() => [
  motherFilled.value && 'MOTHER', fatherFilled.value && 'FATHER', guardianFilled.value && 'GUARDIAN',
].filter(Boolean))
// Keep the primary choice pointed at someone who's actually filled in.
watchEffect(() => {
  if (filledSlots.value.length && !filledSlots.value.includes(f.primary_parent)) f.primary_parent = filledSlots.value[0]
})
const complete = computed(() => !!f.full_name.trim() && !!f.dob && !!f.gender && !!f.classroom_id
  && (!multiBranch.value || !!branchId.value) && hasAParent.value)
const busy = ref(false); const err = ref('')
const { t: tt } = useLang()

/**
 * A child with the same full name and date of birth is almost certainly already on file.
 * The server says who and where; this offers the way forward for each case — bring back a
 * deactivated record here, ask for a child at another branch to join this one (a super
 * admin approves the move), or confirm it really is a different child.
 */
const reactivatable = ref(null)   // { kind, id, name } from the server's 409
const reactivating = ref(false)
const duplicate = ref(null)       // { student_id, name, branch, here, active }

async function save(confirmNew = false) {
  err.value = ''; reactivatable.value = null; duplicate.value = null; moveSent.value = false; busy.value = true
  try {
    const r = await $fetch('/api/admin/children', { method: 'POST', body: { ...f, confirm_new: confirmNew || undefined } })
    emit('saved', r)
  } catch (e) {
    // createError's payload sits under e.data; its own `data` is one level deeper.
    const offer = e?.data?.data ?? e?.data
    if (offer?.reactivatable) reactivatable.value = offer
    if (offer?.duplicate) duplicate.value = offer.duplicate
    err.value = e?.data?.message || tt('cp.couldNotSave')
  } finally { busy.value = false }
}

const moveBusy = ref(false); const moveSent = ref(false)
async function requestMove() {
  if (!f.classroom_id) { err.value = tt('student.needClass'); return }
  moveBusy.value = true
  try {
    await $fetch('/api/admin/transfers', {
      method: 'POST', body: { studentId: duplicate.value.student_id, classroomId: f.classroom_id },
    })
    moveSent.value = true; err.value = ''
  } catch (e) { err.value = e?.data?.message || tt('cp.couldNotSave') }
  finally { moveBusy.value = false }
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

    <div v-if="duplicate" class="sc-card border-sc-warning-700 bg-sc-honey-100 p-3 space-y-2">
      <p v-if="moveSent" class="text-[13px] text-sc-success-700">✓ {{ tt('student.requestSent') }}</p>
      <div v-else class="flex gap-2 flex-wrap">
        <button v-if="!duplicate.here" class="sc-btn-primary h-9" :disabled="moveBusy" @click="requestMove">
          {{ tt('student.requestMove', { name: duplicate.name }) }}
        </button>
        <button class="sc-btn-secondary h-9" :disabled="busy" @click="save(true)">{{ tt('student.registerAnyway') }}</button>
      </div>
    </div>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">{{ tt('common.child') }}</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="fn">{{ tt('cp.fullName') }} <RequiredTag /></label><input id="fn" v-model="f.full_name" class="sc-input" required /></div>
        <div><label class="sc-label" for="nn">{{ tt('cp.nickname') }}</label><input id="nn" v-model="f.nickname" class="sc-input" :placeholder="tt('ac.nicknameDefault')" /></div>
        <div><label class="sc-label" for="db">{{ tt('cp.dob') }} <RequiredTag /></label><input id="db" v-model="f.dob" type="date" class="sc-input" required /></div>
        <div>
          <label class="sc-label" for="gd">{{ tt('cp.gender') }} <RequiredTag /></label>
          <select id="gd" v-model="f.gender" class="sc-input" required><option value="FEMALE">{{ tt('cp.female') }}</option><option value="MALE">{{ tt('cp.male') }}</option></select>
        </div>
        <div v-if="multiBranch">
          <label class="sc-label" for="br">{{ tt('common.branch') }} <RequiredTag /></label>
          <select id="br" v-model="branchId" class="sc-input" required>
            <option value="">{{ tt('common.chooseOne') }}</option>
            <option v-for="c in centres" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
          <p class="sc-hint mt-1">{{ tt('ac.branchHint') }}</p>
        </div>
        <div>
          <label class="sc-label" for="cr">{{ tt('common.classroom') }} <RequiredTag /></label>
          <select id="cr" v-model="f.classroom_id" class="sc-input" required :disabled="multiBranch && !branchId">
            <option value="">{{ multiBranch && !branchId ? tt('ac.chooseBranchFirst') : tt('common.chooseOne') }}</option>
            <option v-for="r in roomsForBranch" :key="r.id" :value="r.id">{{ r.name }} — {{ r.program }}</option>
          </select>
          <p class="sc-hint mt-1">{{ tt('ac.programmeFromClass') }}</p>
        </div>
        <div><label class="sc-label" for="en">{{ tt('ac.enrolmentDate') }}</label><input id="en" v-model="f.enrolled_on" type="date" class="sc-input" /></div>
        <div><label class="sc-label" for="nf">{{ tt('ac.nfcUid') }}</label><input id="nf" v-model="f.nfc_uid" class="sc-input" :placeholder="tt('ac.nfcLater')" /></div>
      </div>
      <div>
        <label class="sc-label" for="ad">{{ tt('ac.homeAddress') }}</label>
        <textarea id="ad" v-model="f.address" rows="2" class="sc-input" :placeholder="tt('ac.addressPlaceholder')" />
      </div>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">{{ tt('ac.health') }}</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="al">{{ tt('cp.allergies') }}</label><input id="al" v-model="f.allergies" class="sc-input" :placeholder="tt('ac.allergiesPlaceholder')" /></div>
        <div><label class="sc-label" for="bl">{{ tt('cp.bloodType') }}</label><input id="bl" v-model="f.blood_type" class="sc-input" /></div>
        <div class="sm:col-span-2"><label class="sc-label" for="mn">{{ tt('cp.medicalNotes') }}</label><input id="mn" v-model="f.medical_notes" class="sc-input" /></div>
        <div class="sm:col-span-2"><label class="sc-label" for="dn">{{ tt('cp.dietaryNotes') }}</label><input id="dn" v-model="f.dietary_notes" class="sc-input" /></div>
      </div>
      <label class="flex items-center gap-2 text-[13px]"><input type="checkbox" v-model="f.photo_consent" /> {{ tt('cp.consentsPhotos') }}</label>
    </fieldset>

    <div class="rounded-lg border p-3 space-y-1"
         :class="hasAParent ? 'border-sc-n200 bg-sc-n50' : 'border-sc-danger-700 bg-[#FCEAE7]'">
      <h3 class="font-semibold text-sc-n900">
        {{ tt('ac.parentsTitle') }} — {{ tt('ac.atLeastOne') }} <RequiredTag />
      </h3>
      <p class="text-[13px]" :class="hasAParent ? 'text-sc-n500' : 'text-sc-danger-700'">{{ tt('ac.fillAParent') }}</p>
    </div>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">{{ tt('rel.MOTHER') }}</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="mon">{{ tt('common.name') }}</label><input id="mon" v-model="f.mother_name" class="sc-input" /></div>
        <div><label class="sc-label" for="mop">{{ tt('common.phone') }}</label><input id="mop" v-model="f.mother_phone" class="sc-input tnum" /></div>
        <div>
          <label class="sc-label" for="moe">{{ tt('ac.emailHerLogin') }}</label>
          <input id="moe" v-model="f.mother_email" type="email" class="sc-input" :placeholder="tt('ac.herEmail')" />
        </div>
      </div>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">{{ tt('rel.FATHER') }}</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="fan">{{ tt('common.name') }}</label><input id="fan" v-model="f.father_name" class="sc-input" /></div>
        <div><label class="sc-label" for="fap">{{ tt('common.phone') }}</label><input id="fap" v-model="f.father_phone" class="sc-input tnum" /></div>
        <div>
          <label class="sc-label" for="fae">{{ tt('ac.emailHisLogin') }}</label>
          <input id="fae" v-model="f.father_email" type="email" class="sc-input" :placeholder="tt('ac.hisEmail')" />
        </div>
      </div>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">{{ tt('ac.guardian') }}</legend>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="gn">{{ tt('common.name') }}</label><input id="gn" v-model="f.guardian_name" class="sc-input" /></div>
        <div><label class="sc-label" for="gp">{{ tt('common.phone') }}</label><input id="gp" v-model="f.guardian_phone" class="sc-input tnum" /></div>
        <div>
          <label class="sc-label" for="gr">{{ tt('ac.guardianIs') }}</label>
          <select id="gr" v-model="f.guardian_relationship" class="sc-input">
            <option value="GUARDIAN">{{ tt('rel.GUARDIAN') }}</option>
            <option value="GRANDPARENT">{{ tt('rel.GRANDPARENT') }}</option>
            <option value="OTHER">{{ tt('rel.OTHER') }}</option>
          </select>
        </div>
        <div>
          <label class="sc-label" for="ge">{{ tt('ac.emailTheirLogin') }}</label>
          <input id="ge" v-model="f.guardian_email" type="email" class="sc-input" :placeholder="tt('ac.theirEmail')" />
        </div>
      </div>
    </fieldset>

    <p v-if="missingEmail" class="sc-card border-sc-warning-700 bg-sc-honey-100 text-sc-warning-700 p-3 text-[13px]">
      {{ tt('ac.noEmailWarning') }}
    </p>

    <fieldset v-if="hasAParent" class="space-y-2">
      <legend class="font-semibold text-sc-n900 mb-1">{{ tt('ac.primaryContact') }}</legend>
      <p class="sc-hint">{{ tt('ac.primaryHint') }}</p>
      <div class="flex gap-2 flex-wrap">
        <label v-if="motherFilled" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
               :class="f.primary_parent==='MOTHER' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
          <input type="radio" value="MOTHER" v-model="f.primary_parent" class="hidden" />{{ tt('rel.MOTHER') }}
        </label>
        <label v-if="fatherFilled" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
               :class="f.primary_parent==='FATHER' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
          <input type="radio" value="FATHER" v-model="f.primary_parent" class="hidden" />{{ tt('rel.FATHER') }}
        </label>
        <label v-if="guardianFilled" class="px-3 py-1.5 rounded-full border text-[13px] cursor-pointer"
               :class="f.primary_parent==='GUARDIAN' ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700' : 'border-sc-n300'">
          <input type="radio" value="GUARDIAN" v-model="f.primary_parent" class="hidden" />{{ tt('rel.' + f.guardian_relationship) }}
        </label>
      </div>
    </fieldset>

    <fieldset class="space-y-3">
      <legend class="font-semibold text-sc-n900 mb-2">{{ tt('cp.emergencyContact') }}</legend>
      <div class="grid sm:grid-cols-3 gap-3">
        <div><label class="sc-label" for="en1">{{ tt('common.name') }}</label><input id="en1" v-model="f.emergency_name" class="sc-input" /></div>
        <div><label class="sc-label" for="ep">{{ tt('common.phone') }}</label><input id="ep" v-model="f.emergency_phone" class="sc-input tnum" /></div>
        <div><label class="sc-label" for="er">{{ tt('cp.relationship') }}</label><input id="er" v-model="f.emergency_relationship" class="sc-input" /></div>
      </div>
    </fieldset>

    <p v-if="!complete" class="sc-hint text-right">{{ tt('common.fillRequired') }}</p>
    <div class="flex gap-2 justify-end pt-3 border-t border-sc-n200">
      <button class="sc-btn-secondary" @click="emit('close')">{{ tt('common.cancel') }}</button>
      <button class="sc-btn-primary" :disabled="busy || !complete" @click="save()">{{ busy ? tt('common.saving') : tt('children.addChild') }}</button>
    </div>
  </div>
</template>
