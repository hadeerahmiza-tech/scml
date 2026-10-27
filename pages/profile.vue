<script setup>
const { user, fetchMe } = useAuth()
definePageMeta({ title: 'My profile', layout: computed(() => useAuth().user.value?.role === 'PARENT' ? 'family' : 'default') })
const { data: me, refresh } = await useFetch('/api/auth/profile')
const { t } = useLang()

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
    ok.value = 'Saved.'
    await Promise.all([refresh(), fetchMe()])
  } catch (e) { err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-4 max-w-2xl">
    <h1 class="text-xl font-semibold">My profile</h1>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section class="sc-card p-5 space-y-3">
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="fn">Full name</label>
          <input id="fn" v-model="f.full_name" class="sc-input" />
        </div>
        <div>
          <label class="sc-label" for="ph">Phone</label>
          <input id="ph" v-model="f.phone" class="sc-input tnum" placeholder="012-345 6789" />
        </div>
      </div>
      <div v-if="me?.role !== 'PARENT'" class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="nn">Nickname</label>
          <input id="nn" v-model="f.nickname" class="sc-input" placeholder="What you go by day to day" />
          <p class="sc-hint mt-1">Lets people find you by the name they know, even if it's not your legal name.</p>
        </div>
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="em">Email</label>
          <input id="em" :value="me?.email" class="sc-input bg-sc-n100" disabled />
          <p class="sc-hint mt-1">This is your sign-in name. Ask an admin to change it.</p>
        </div>
        <div>
          <label class="sc-label" for="ro">Role</label>
          <input id="ro" :value="me?.role" class="sc-input bg-sc-n100" disabled />
        </div>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.full_name.trim()" @click="save">
        {{ busy ? 'Saving…' : 'Save changes' }}
      </button>
    </section>

    <section v-if="me?.role !== 'PARENT'" class="sc-card p-5 space-y-3">
      <h2 class="font-semibold text-sc-n900 mb-4">Employment details</h2>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="sd">Start date</label>
          <input id="sd" v-model="f.start_date" type="date" class="sc-input" />
        </div>
        <div>
          <label class="sc-label" for="sn">Staff number</label>
          <input id="sn" v-model="f.staff_number" class="sc-input" />
        </div>
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="kn">KWSP / EPF number</label>
          <input id="kn" v-model="f.kwsp_number" class="sc-input tnum" />
        </div>
        <div>
          <label class="sc-label" for="tn">Income tax number <span class="text-sc-n400">(optional)</span></label>
          <input id="tn" v-model="f.income_tax_number" class="sc-input tnum" />
        </div>
      </div>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="bn">Bank</label>
          <input id="bn" v-model="f.bank_name" class="sc-input" list="bank-list" />
          <datalist id="bank-list">
            <option v-for="b in banks" :key="b" :value="b" />
          </datalist>
        </div>
        <div>
          <label class="sc-label" for="ba">Bank account number</label>
          <input id="ba" v-model="f.bank_account_number" class="sc-input tnum" />
        </div>
      </div>
      <div>
        <label class="flex items-center gap-2 cursor-pointer">
          <input v-model="f.has_kap_certificate" type="checkbox" class="w-4 h-4" />
          <span class="sc-label mb-0">I have a KAP certificate</span>
        </label>
      </div>
    </section>

    <section v-if="me?.role !== 'PARENT'" class="sc-card p-5 space-y-4">
      <h2 class="font-semibold text-sc-n900 mb-3">Emergency contact – Spouse</h2>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="spn">Name</label>
          <input id="spn" v-model="f.spouse_name" class="sc-input" />
        </div>
        <div>
          <label class="sc-label" for="spp">Phone</label>
          <input id="spp" v-model="f.spouse_phone" class="sc-input tnum" />
        </div>
      </div>
      <div>
        <label class="sc-label" for="spr">Relationship</label>
        <input id="spr" v-model="f.spouse_relationship" class="sc-input" placeholder="e.g. Spouse" />
      </div>
    </section>

    <section v-if="me?.role !== 'PARENT'" class="sc-card p-5 space-y-4">
      <h2 class="font-semibold text-sc-n900 mb-3">Emergency contact – Guardian</h2>
      <div class="grid sm:grid-cols-2 gap-3">
        <div>
          <label class="sc-label" for="gn">Name</label>
          <input id="gn" v-model="f.guardian_name" class="sc-input" />
        </div>
        <div>
          <label class="sc-label" for="gp">Phone</label>
          <input id="gp" v-model="f.guardian_phone" class="sc-input tnum" />
        </div>
      </div>
      <div>
        <label class="sc-label" for="gr">Relationship</label>
        <input id="gr" v-model="f.guardian_relationship" class="sc-input" placeholder="e.g. Parent, Sibling" />
      </div>
    </section>

    <section v-if="me?.classrooms?.length" class="sc-card p-5">
      <h2 class="font-semibold mb-2">My classrooms</h2>
      <div class="flex flex-wrap gap-2">
        <span v-for="c in me.classrooms" :key="c" class="sc-chip-honey">{{ c }}</span>
      </div>
    </section>

    <section v-if="me?.children?.length" class="sc-card p-5">
      <h2 class="font-semibold mb-2">My children</h2>
      <ul class="space-y-1">
        <li v-for="c in me.children" :key="c.id" class="text-[13px]">
          <strong class="text-sc-n900">{{ c.name }}</strong>
          <span class="text-sc-n500"> — you are their {{ c.relationship.toLowerCase() }}</span>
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
          <label class="sc-label" for="mv-to">{{ t('parentBranch.moveTo') }}</label>
          <select id="mv-to" v-model="moveTo" class="sc-input">
            <option value="" disabled>{{ t('centres.chooseBranch') }}</option>
            <option v-for="c in (openBranches || []).filter((c) => c.id !== branch?.home?.id)" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </div>
        <div>
          <label class="sc-label" for="mv-why">{{ t('parentBranch.why') }}</label>
          <input id="mv-why" v-model="moveWhy" class="sc-input" :placeholder="t('parentBranch.whyPlaceholder')" />
        </div>
      </div>
      <button class="sc-btn-secondary" :disabled="moveBusy || !moveTo || moveWhy.trim().length < 5" @click="requestMove">
        {{ t('parentBranch.send') }}
      </button>
    </section>

    <section class="sc-card p-5">
      <h2 class="font-semibold mb-1">Security</h2>
      <p class="sc-hint mb-3">Last signed in {{ me?.last_login_at ? new Date(me.last_login_at).toLocaleString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) : '—' }}</p>
      <NuxtLink to="/change-password" class="sc-btn-secondary">Change my password</NuxtLink>
    </section>
  </div>
</template>
