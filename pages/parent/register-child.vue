<script setup>
definePageMeta({ layout: 'family', title: 'Register a child' })
const { t } = useLang()
const { data: centres } = await useFetch('/api/centres-public')
// Where this child goes: the parent's home branch (or, for an older account, their eldest
// child's). Only a family with neither is asked.
const { data: branch } = await useFetch('/api/parent/branch')
const f = reactive({
  full_name:'', nickname:'', mykid_no:'', dob:'', gender:'FEMALE',
  relationship:'MOTHER', phone:'', enrolled_on: new Date().toISOString().slice(0,10),
  photo_consent:true, allergies:'', medical_notes:'', dietary_notes:'', blood_type:'',
  emergency_name:'', emergency_phone:'', emergency_relationship:'',
  centre_id: '',
})
const busy = ref(false); const err = ref(''); const done = ref(false)
const needsCentre = computed(() => !branch.value?.registersAt && (centres.value?.length || 0) > 1)
async function submit() {
  err.value=''; busy.value=true
  try {
    const body = { ...f, centre_id: f.centre_id ? Number(f.centre_id) : (centres.value?.length === 1 ? centres.value[0].id : undefined) }
    await $fetch('/api/parent/children', { method:'POST', body })
    done.value = true
  }
  catch(e){ err.value = e?.data?.message || 'Could not send the registration.' }
  finally { busy.value=false }
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">Register your child</h1>
      <p class="sc-hint">Fill in what you know. The centre will check it and tell you which class your child joins.</p>
    </div>

    <div v-if="done" class="sc-card p-6 text-center space-y-3" style="border-radius:12px">
      <div class="text-3xl">✓</div>
      <h2 class="font-brand text-xl text-sc-ink">Sent to the centre</h2>
      <p class="text-[14px] text-sc-n700">
        The office has been notified. Once they place your child in a class you will get a message here,
        and their day will start appearing on your Today screen.
      </p>
      <NuxtLink to="/parent" class="sc-btn-primary">Back to Today</NuxtLink>
    </div>

    <template v-else>
      <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3" style="border-radius:12px">⚠ {{ err }}</p>

      <section class="sc-card p-4 space-y-3" style="border-radius:12px">
        <h2 class="font-semibold text-sc-n900">About your child</h2>
        <div><label class="sc-label" for="fn">Full name</label><input id="fn" v-model="f.full_name" class="sc-input" /></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="sc-label" for="nn">What you call them</label><input id="nn" v-model="f.nickname" class="sc-input" /></div>
          <div>
            <label class="sc-label" for="gd">Gender</label>
            <select id="gd" v-model="f.gender" class="sc-input"><option value="FEMALE">Girl</option><option value="MALE">Boy</option></select>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="sc-label" for="mk">MyKid number</label><input id="mk" v-model="f.mykid_no" class="sc-input tnum" placeholder="230814-14-0234" /></div>
          <div><label class="sc-label" for="db">Date of birth</label><input id="db" v-model="f.dob" type="date" class="sc-input" /></div>
        </div>
        <div><label class="sc-label" for="st">Hoped start date</label><input id="st" v-model="f.enrolled_on" type="date" class="sc-input" /></div>
        <p v-if="branch?.registersAt" class="sc-hint">{{ t('parentBranch.registeringAt', { name: branch.registersAt.name }) }}</p>
        <div v-if="needsCentre">
          <label class="sc-label" for="ct">Which branch?</label>
          <select id="ct" v-model="f.centre_id" class="sc-input">
            <option value="" disabled>Choose a branch…</option>
            <option v-for="c in centres" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <p class="sc-hint">The centre chooses the class from your child's age, so there is nothing to pick here.</p>
      </section>

      <section class="sc-card p-4 space-y-3" style="border-radius:12px">
        <h2 class="font-semibold text-sc-n900">Health</h2>
        <div><label class="sc-label" for="al">Allergies</label><input id="al" v-model="f.allergies" class="sc-input" placeholder="Peanut; Egg — leave blank if none" /></div>
        <div><label class="sc-label" for="mn">Anything the carers should know</label><input id="mn" v-model="f.medical_notes" class="sc-input" placeholder="e.g. mild asthma, inhaler in bag" /></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="sc-label" for="dn">Food to avoid</label><input id="dn" v-model="f.dietary_notes" class="sc-input" /></div>
          <div><label class="sc-label" for="bt">Blood type</label><input id="bt" v-model="f.blood_type" class="sc-input" /></div>
        </div>
        <label class="flex items-center gap-2 text-[13px]">
          <input type="checkbox" v-model="f.photo_consent" />
          I allow photos of my child in the app
        </label>
      </section>

      <section class="sc-card p-4 space-y-3" style="border-radius:12px">
        <h2 class="font-semibold text-sc-n900">You</h2>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="sc-label" for="rl">You are their</label>
            <select id="rl" v-model="f.relationship" class="sc-input">
              <option>MOTHER</option><option>FATHER</option><option>GRANDPARENT</option><option>GUARDIAN</option><option>OTHER</option>
            </select>
          </div>
          <div><label class="sc-label" for="ph">Your phone</label><input id="ph" v-model="f.phone" class="sc-input tnum" /></div>
        </div>
      </section>

      <section class="sc-card p-4 space-y-3" style="border-radius:12px">
        <h2 class="font-semibold text-sc-n900">Emergency contact</h2>
        <p class="sc-hint">Someone else we can call if we cannot reach you.</p>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="sc-label" for="en">Name</label><input id="en" v-model="f.emergency_name" class="sc-input" /></div>
          <div><label class="sc-label" for="ep">Phone</label><input id="ep" v-model="f.emergency_phone" class="sc-input tnum" /></div>
        </div>
        <div><label class="sc-label" for="er">Relationship</label><input id="er" v-model="f.emergency_relationship" class="sc-input" placeholder="e.g. Grandmother" /></div>
      </section>

      <button class="sc-btn-primary w-full" :disabled="busy || !f.full_name || !f.mykid_no || !f.dob || (needsCentre && !f.centre_id)" @click="submit">
        {{ busy ? 'Sending…' : 'Send to the centre' }}
      </button>
    </template>
  </div>
</template>
