<script setup>
const { user, fetchMe } = useAuth()
definePageMeta({ title: 'account.myProfile', layout: computed(() => useAuth().user.value?.role === 'PARENT' ? 'family' : 'default') })
const { data: me, refresh } = await useFetch('/api/auth/profile')
const { t, dateLocale } = useLang()

// A parent's home branch is changed by a super admin; the parent asks from here.
const isParent = computed(() => user.value?.role === 'PARENT')
const { data: branch } = await useFetch('/api/parent/branch', { immediate: isParent.value, default: () => null })
const { data: openBranches } = await useFetch('/api/centres-public', { immediate: isParent.value, default: () => [] })
const moveTo = ref(''); const moveWhy = ref(''); const moveBusy = ref(false); const moveOk = ref(''); const moveErr = ref('')
async function requestMove() {
  moveOk.value = ''; moveErr.value = ''; moveBusy.value = true
  try {
    await $fetch('/api/parent/branch/request', { method: 'POST', body: { centreId: Number(moveTo.value), reason: moveWhy.value } })
    moveOk.value = t('parentBranch.requestSent'); moveTo.value = ''; moveWhy.value = ''
  } catch (e) { moveErr.value = e?.data?.message || t('parentBranch.requestFailed') }
  finally { moveBusy.value = false }
}
const f = reactive({
  full_name: '', nickname: '', phone: '', start_date: '', staff_number: '', kwsp_number: '',
  income_tax_number: '', bank_name: '', bank_account_number: '', has_kap_certificate: false,
  spouse_name: '', spouse_phone: '', spouse_relationship: '',
  guardian_name: '', guardian_phone: '', guardian_relationship: ''
})
const banks = ['Bank Negara', 'Maybank', 'CIMB', 'Public Bank', 'Hong Leong Bank', 'AmBank', 'OCBC', 'RHB Bank', 'Bank Islam', 'Affin Bank', 'Alliance Bank', 'Bank Muamalat', 'Standard Chartered', 'HSBC', 'Citibank']
watchEffect(() => {
  if (me.value) {
    f.full_name = me.value.full_name
    f.phone = me.value.phone || ''
    if (me.value.role !== 'PARENT') {
      f.nickname = me.value.nickname || ''
      f.start_date = me.value.start_date ? new Date(me.value.start_date).toISOString().split('T')[0] : ''
      f.staff_number = me.value.staff_number || ''
      f.kwsp_number = me.value.kwsp_number || ''
      f.income_tax_number = me.value.income_tax_number || ''
      f.bank_name = me.value.bank_name || ''
      f.bank_account_number = me.value.bank_account_number || ''
      f.has_kap_certificate = me.value.has_kap_certificate || false
      f.spouse_name = me.value.spouse_name || ''
      f.spouse_phone = me.value.spouse_phone || ''
      f.spouse_relationship = me.value.spouse_relationship || ''
      f.guardian_name = me.value.guardian_name || ''
      f.guardian_phone = me.value.guardian_phone || ''
      f.guardian_relationship = me.value.guardian_relationship || ''
    }
  }
})
const busy = ref(false); const ok = ref(''); const err = ref('')
async function save() {
  ok.value = ''; err.value = ''; busy.value = true
  try {
    await $fetch('/api/auth/profile', { method: 'PUT', body: { ...f } })
    ok.value = t('people.saved')
    await Promise.all([refresh(), fetchMe()])
  } catch (e) { err.value = e?.data?.message || t('cp.couldNotSave') }
  finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-4 max-w-2xl">
    <h1 class="text-xl font-semibold">{{ t('account.myProfile') }}</h1>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section class="sc-card p-5 space-y-3">
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="fn">{{ t('cp.fullName') }} <RequiredTag /></label>
          <input id="fn" v-model="f.full_name" class="sc-input" required />
        </div>
        <div>
          <label class="sc-label" for="ph">{{ t('common.phone') }}</label>
          <input id="ph" v-model="f.phone" class="sc-input tnum" placeholder="012-345 6789" />
        </div>
      </div>
      <div v-if="me?.role !== 'PARENT'" class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="nn">{{ t('cp.nickname') }}</label>
          <input id="nn" v-model="f.nickname" class="sc-input" :placeholder="t('prof.nicknamePlaceholder')" />
          <p class="sc-hint mt-1">{{ t('prof.nicknameHint') }}</p>
        </div>
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="em">{{ t('common.email') }}</label>
          <input id="em" :value="me?.email" class="sc-input bg-sc-n100" disabled />
          <p class="sc-hint mt-1">{{ t('prof.emailHint') }}</p>
        </div>
        <div>
          <label class="sc-label" for="ro">{{ t('people.role') }}</label>
          <input id="ro" :value="me?.role ? t('roleName.' + me.role) : ''" class="sc-input bg-sc-n100" disabled />
        </div>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.full_name.trim()" @click="save">
        {{ busy ? t('common.saving') : t('prof.saveChanges') }}
      </button>
    </section>

    <section v-if="me?.role !== 'PARENT'" class="sc-card p-5 space-y-3">
      <h2 class="font-semibold text-sc-n900 mb-4">{{ t('pp.employment') }}</h2>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="sd">{{ t('pp.startDate') }}</label>
          <input id="sd" v-model="f.start_date" type="date" class="sc-input" />
        </div>
        <div>
          <label class="sc-label" for="sn">{{ t('pp.staffNumber') }}</label>
          <input id="sn" v-model="f.staff_number" class="sc-input" />
        </div>
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="kn">{{ t('prof.kwspNumber') }}</label>
          <input id="kn" v-model="f.kwsp_number" class="sc-input tnum" />
        </div>
        <div>
          <label class="sc-label" for="tn">{{ t('prof.taxNumber') }} <span class="text-sc-n400">{{ t('prof.optional') }}</span></label>
          <input id="tn" v-model="f.income_tax_number" class="sc-input tnum" />
        </div>
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="bn">{{ t('fees.bank') }}</label>
          <input id="bn" v-model="f.bank_name" class="sc-input" list="bank-list" />
          <datalist id="bank-list">
            <option v-for="b in banks" :key="b" :value="b" />
          </datalist>
        </div>
        <div>
          <label class="sc-label" for="ba">{{ t('prof.bankAccount') }}</label>
          <input id="ba" v-model="f.bank_account_number" class="sc-input tnum" />
        </div>
      </div>
      <div>
        <label class="flex items-center gap-2 cursor-pointer">
          <input v-model="f.has_kap_certificate" type="checkbox" class="w-4 h-4" />
          <span class="sc-label mb-0">{{ t('prof.kapCertificate') }}</span>
        </label>
      </div>
    </section>

    <section v-if="me?.role !== 'PARENT'" class="sc-card p-5 space-y-4">
      <h2 class="font-semibold text-sc-n900 mb-3">{{ t('pp.spouseEmergency') }}</h2>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="spn">{{ t('common.name') }}</label>
          <input id="spn" v-model="f.spouse_name" class="sc-input" />
        </div>
        <div>
          <label class="sc-label" for="spp">{{ t('common.phone') }}</label>
          <input id="spp" v-model="f.spouse_phone" class="sc-input tnum" />
        </div>
      </div>
      <div>
        <label class="sc-label" for="spr">{{ t('cp.relationship') }}</label>
        <input id="spr" v-model="f.spouse_relationship" class="sc-input" :placeholder="t('prof.spousePlaceholder')" />
      </div>
    </section>

    <section v-if="me?.role !== 'PARENT'" class="sc-card p-5 space-y-4">
      <h2 class="font-semibold text-sc-n900 mb-3">{{ t('pp.guardianEmergency') }}</h2>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="gn">{{ t('common.name') }}</label>
          <input id="gn" v-model="f.guardian_name" class="sc-input" />
        </div>
        <div>
          <label class="sc-label" for="gp">{{ t('common.phone') }}</label>
          <input id="gp" v-model="f.guardian_phone" class="sc-input tnum" />
        </div>
      </div>
      <div>
        <label class="sc-label" for="gr">{{ t('cp.relationship') }}</label>
        <input id="gr" v-model="f.guardian_relationship" class="sc-input" :placeholder="t('prof.guardianPlaceholder')" />
      </div>
    </section>

    <section v-if="me?.classrooms?.length" class="sc-card p-5">
      <h2 class="font-semibold mb-2">{{ t('prof.myClassrooms') }}</h2>
      <div class="flex flex-wrap gap-2">
        <span v-for="c in me.classrooms" :key="c" class="sc-chip-honey">{{ c }}</span>
      </div>
    </section>

    <section v-if="me?.children?.length" class="sc-card p-5">
      <h2 class="font-semibold mb-2">{{ t('prof.myChildren') }}</h2>
      <ul class="space-y-1">
        <li v-for="c in me.children" :key="c.id" class="text-[13px]">
          <strong class="text-sc-n900">{{ c.name }}</strong>
          <span class="text-sc-n500">{{ t('prof.youAreTheir', { rel: t('rel.' + c.relationship) }) }}</span>
        </li>
      </ul>
    </section>

    <section v-if="isParent" class="sc-card p-5 space-y-3">
      <h2 class="font-semibold">{{ t('parentBranch.title') }}</h2>
      <p class="text-[14px]">
        {{ t('parentBranch.home') }}: <strong class="text-sc-n900">{{ branch?.home?.name || t('parentBranch.none') }}</strong>
      </p>
      <p class="sc-hint">{{ t('parentBranch.hint') }}</p>
      <p v-if="moveOk" class="text-[13px] text-sc-success-700">✓ {{ moveOk }}</p>
      <p v-if="moveErr" class="text-[13px] text-sc-danger-700">⚠ {{ moveErr }}</p>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="mv-to">{{ t('parentBranch.moveTo') }} <RequiredTag /></label>
          <select id="mv-to" v-model="moveTo" class="sc-input">
            <option value="" disabled>{{ t('centres.chooseBranch') }}</option>
            <option v-for="c in (openBranches || []).filter((c) => c.id !== branch?.home?.id)" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <div>
          <label class="sc-label" for="mv-why">{{ t('parentBranch.why') }} <RequiredTag /></label>
          <input id="mv-why" v-model="moveWhy" class="sc-input" :placeholder="t('parentBranch.whyPlaceholder')" />
        </div>
      </div>
      <button class="sc-btn-secondary" :disabled="moveBusy || !moveTo || moveWhy.trim().length < 5" @click="requestMove">
        {{ t('parentBranch.send') }}
      </button>
    </section>

    <section class="sc-card p-5">
      <h2 class="font-semibold mb-1">{{ t('prof.security') }}</h2>
      <p class="sc-hint mb-3">{{ t('pp.lastSignedIn') }} {{ me?.last_login_at ? new Date(me.last_login_at).toLocaleString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) : '—' }}</p>
      <NuxtLink to="/change-password" class="sc-btn-secondary">{{ t('prof.changePassword') }}</NuxtLink>
    </section>
  </div>
</template>
