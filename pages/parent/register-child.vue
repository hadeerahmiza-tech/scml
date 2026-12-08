<script setup>
definePageMeta({ layout: 'family', title: 'reg.title' })
const { t } = useLang()
const { user } = useAuth()
const { data: centres } = await useFetch('/api/centres-public')
// Where this child goes: the parent's home branch (or, for an older account, their eldest
// child's). Only a family with neither is asked.
const { data: branch } = await useFetch('/api/parent/branch')
const f = reactive({
  full_name:'', nickname:'', dob:'', gender:'FEMALE',
  relationship:'MOTHER', phone:'', enrolled_on: malaysiaToday(),
  photo_consent:true, allergies:'', medical_notes:'', dietary_notes:'', blood_type:'',
  emergency_name:'', emergency_phone:'', emergency_relationship:'',
  centre_id: '',
})
const busy = ref(false); const err = ref(''); const done = ref(false)
const needsCentre = computed(() => !branch.value?.registersAt && (centres.value?.length || 0) > 1)
// Every child needs at least one parent or guardian on file — here that is the person
// signed in, so their relationship and a phone number are required.
const complete = computed(() =>
  !!f.full_name.trim() && !!f.dob && !!f.gender && !!f.relationship && !!f.phone.trim()
  && (!needsCentre.value || !!f.centre_id))
async function submit() {
  err.value=''; busy.value=true
  try {
    const body = { ...f, centre_id: f.centre_id ? Number(f.centre_id) : (centres.value?.length === 1 ? centres.value[0].id : undefined) }
    await $fetch('/api/parent/children', { method:'POST', body })
    done.value = true
  }
  catch(e){ err.value = e?.data?.message || t('reg.couldNotSend') }
  finally { busy.value=false }
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">{{ t('reg.title') }}</h1>
      <p class="sc-hint">{{ t('reg.sub') }}</p>
    </div>

    <div v-if="done" class="sc-card p-6 text-center space-y-3" style="border-radius:12px">
      <div class="text-3xl">✓</div>
      <h2 class="font-brand text-xl text-sc-ink">{{ t('reg.sentTitle') }}</h2>
      <p class="text-[14px] text-sc-n700">
        {{ t('reg.sentBody') }}
      </p>
      <NuxtLink to="/parent" class="sc-btn-primary">{{ t('reg.backToToday') }}</NuxtLink>
    </div>

    <template v-else>
      <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3" style="border-radius:12px">⚠ {{ err }}</p>

      <section class="sc-card p-4 space-y-3" style="border-radius:12px">
        <h2 class="font-semibold text-sc-n900">{{ t('reg.aboutChild') }}</h2>
        <div><label class="sc-label" for="fn">{{ t('cp.fullName') }} <RequiredTag /></label><input id="fn" v-model="f.full_name" class="sc-input" required /></div>
        <div class="grid sm:grid-cols-2 gap-3">
          <div><label class="sc-label" for="nn">{{ t('reg.whatYouCall') }}</label><input id="nn" v-model="f.nickname" class="sc-input" /></div>
          <div>
            <label class="sc-label" for="gd">{{ t('cp.gender') }} <RequiredTag /></label>
            <select id="gd" v-model="f.gender" class="sc-input" required><option value="FEMALE">{{ t('reg.girl') }}</option><option value="MALE">{{ t('reg.boy') }}</option></select>
          </div>
        </div>
        <div class="grid sm:grid-cols-2 gap-3">
          <div><label class="sc-label" for="db">{{ t('cp.dob') }} <RequiredTag /></label><input id="db" v-model="f.dob" type="date" class="sc-input" required /></div>
          <div><label class="sc-label" for="st">{{ t('reg.startDate') }}</label><input id="st" v-model="f.enrolled_on" type="date" class="sc-input" /></div>
        </div>
        <p v-if="branch?.registersAt" class="sc-hint">{{ t('parentBranch.registeringAt', { name: branch.registersAt.name }) }}</p>
        <div v-if="needsCentre">
          <label class="sc-label" for="ct">{{ t('reg.whichBranch') }} <RequiredTag /></label>
          <select id="ct" v-model="f.centre_id" class="sc-input" required>
            <option value="" disabled>{{ t('centres.chooseBranch') }}</option>
            <option v-for="c in centres" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <p class="sc-hint">{{ t('reg.classFromAge') }}</p>
      </section>

      <section class="sc-card p-4 space-y-3" style="border-radius:12px">
        <h2 class="font-semibold text-sc-n900">{{ t('reg.you') }} <RequiredTag /></h2>
        <p class="sc-hint">{{ t('reg.youHint') }}</p>
        <div><label class="sc-label" for="yn">{{ t('reg.yourName') }}</label><input id="yn" :value="user?.full_name" class="sc-input bg-sc-n100" disabled /></div>
        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label class="sc-label" for="rl">{{ t('reg.youAreTheir') }} <RequiredTag /></label>
            <select id="rl" v-model="f.relationship" class="sc-input" required>
              <option value="MOTHER">{{ t('rel.MOTHER') }}</option><option value="FATHER">{{ t('rel.FATHER') }}</option><option value="GRANDPARENT">{{ t('rel.GRANDPARENT') }}</option><option value="GUARDIAN">{{ t('rel.GUARDIAN') }}</option><option value="OTHER">{{ t('rel.OTHER') }}</option>
            </select>
          </div>
          <div><label class="sc-label" for="ph">{{ t('reg.yourPhone') }} <RequiredTag /></label><input id="ph" v-model="f.phone" type="tel" inputmode="tel" class="sc-input tnum" placeholder="012-345 6789" required /></div>
        </div>
      </section>

      <section class="sc-card p-4 space-y-3" style="border-radius:12px">
        <h2 class="font-semibold text-sc-n900">{{ t('ac.health') }}</h2>
        <div><label class="sc-label" for="al">{{ t('cp.allergies') }}</label><input id="al" v-model="f.allergies" class="sc-input" :placeholder="t('reg.allergiesPlaceholder')" /></div>
        <div><label class="sc-label" for="mn">{{ t('reg.carersShouldKnow') }}</label><input id="mn" v-model="f.medical_notes" class="sc-input" :placeholder="t('reg.carersPlaceholder')" /></div>
        <div class="grid sm:grid-cols-2 gap-3">
          <div><label class="sc-label" for="dn">{{ t('reg.foodToAvoid') }}</label><input id="dn" v-model="f.dietary_notes" class="sc-input" /></div>
          <div><label class="sc-label" for="bt">{{ t('cp.bloodType') }}</label><input id="bt" v-model="f.blood_type" class="sc-input" /></div>
        </div>
        <label class="flex items-center gap-2 text-[13px]">
          <input type="checkbox" v-model="f.photo_consent" />
          {{ t('reg.allowPhotos') }}
        </label>
      </section>

      <section class="sc-card p-4 space-y-3" style="border-radius:12px">
        <h2 class="font-semibold text-sc-n900">{{ t('cp.emergencyContact') }}</h2>
        <p class="sc-hint">{{ t('reg.emergencyHint') }}</p>
        <div class="grid sm:grid-cols-2 gap-3">
          <div><label class="sc-label" for="en">{{ t('common.name') }}</label><input id="en" v-model="f.emergency_name" class="sc-input" /></div>
          <div><label class="sc-label" for="ep">{{ t('common.phone') }}</label><input id="ep" v-model="f.emergency_phone" type="tel" inputmode="tel" class="sc-input tnum" /></div>
        </div>
        <div><label class="sc-label" for="er">{{ t('cp.relationship') }}</label><input id="er" v-model="f.emergency_relationship" class="sc-input" :placeholder="t('reg.relationshipPlaceholder')" /></div>
      </section>

      <p v-if="!complete" class="sc-hint text-center">{{ t('common.fillRequired') }}</p>
      <button class="sc-btn-primary w-full" :disabled="busy || !complete" @click="submit">
        {{ busy ? t('common.sending') : t('reg.send') }}
      </button>
    </template>
  </div>
</template>
