<script setup>
const props = defineProps({ rooms: Array })
const emit = defineEmits(['saved', 'close'])
const f = reactive({
  full_name:'', nickname:'', mykid_no:'', dob:'', gender:'FEMALE', classroom_id:'',
  enrolled_on: new Date().toISOString().slice(0,10), photo_consent:true,
  allergies:'', medical_notes:'', dietary_notes:'', blood_type:'', nfc_uid:'',
  guardian_name:'', guardian_relationship:'MOTHER', guardian_phone:'', guardian_email:'', guardian_ic:'',
  emergency_name:'', emergency_phone:'', emergency_relationship:'',
})
const busy = ref(false); const err = ref('')
async function save() {
  err.value=''; busy.value=true
  try { const r = await $fetch('/api/admin/children', { method:'POST', body:{...f} }); emit('saved', r) }
  catch(e){ err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value=false }
}
</script>
<template>
  <div class="space-y-4">
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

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
        <div>
          <label class="sc-label" for="cr">Classroom (required)</label>
          <select id="cr" v-model="f.classroom_id" class="sc-input">
            <option value="">Choose…</option>
            <option v-for="r in rooms" :key="r.id" :value="r.id">{{ r.name }} — {{ r.program }}</option>
          </select>
          <p class="sc-hint mt-1">The programme is taken from the classroom.</p>
        </div>
        <div><label class="sc-label" for="en">Enrolment date</label><input id="en" v-model="f.enrolled_on" type="date" class="sc-input" /></div>
        <div><label class="sc-label" for="nf">NFC card UID</label><input id="nf" v-model="f.nfc_uid" class="sc-input" placeholder="Optional — can be tapped later" /></div>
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
      <legend class="font-semibold text-sc-n900 mb-2">Parent / guardian</legend>
      <p class="sc-hint">If you give an email, a parent login is created so they can see this child.</p>
      <div class="grid sm:grid-cols-2 gap-3">
        <div><label class="sc-label" for="gn">Name</label><input id="gn" v-model="f.guardian_name" class="sc-input" /></div>
        <div>
          <label class="sc-label" for="gr">Relationship</label>
          <select id="gr" v-model="f.guardian_relationship" class="sc-input">
            <option>MOTHER</option><option>FATHER</option><option>GRANDPARENT</option><option>GUARDIAN</option><option>OTHER</option>
          </select>
        </div>
        <div><label class="sc-label" for="gp">Phone</label><input id="gp" v-model="f.guardian_phone" class="sc-input tnum" /></div>
        <div><label class="sc-label" for="ge">Email</label><input id="ge" v-model="f.guardian_email" type="email" class="sc-input" /></div>
      </div>
    </fieldset>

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
      <button class="sc-btn-primary" :disabled="busy" @click="save">{{ busy ? 'Saving…' : 'Add child' }}</button>
    </div>
  </div>
</template>
