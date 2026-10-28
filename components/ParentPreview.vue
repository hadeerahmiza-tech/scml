<script setup>
const { t: tt, dateLocale } = useLang()
const props = defineProps({ userId: Number })
const emit = defineEmits(['close'])
const { data: p, pending, refresh } = await useFetch('/api/admin/parent-detail', { query: { id: props.userId } })
const d = (x) => x ? new Date(x).toLocaleDateString(dateLocale.value, { timeZone:'Asia/Kuala_Lumpur' }) : '—'
const money = (n) => 'RM ' + Number(n || 0).toFixed(2)

const editingContact = ref(false)
const contactForm = reactive({ full_name: '', email: '', phone: '', nickname: '' })
const contactBusy = ref(false); const contactErr = ref('')
watchEffect(() => {
  if (p.value) {
    contactForm.full_name = p.value.full_name || ''
    contactForm.email = p.value.email || ''
    contactForm.phone = p.value.phone || ''
    contactForm.nickname = p.value.nickname || ''
  }
})
async function saveContact() {
  contactErr.value = ''; contactBusy.value = true
  try {
    await $fetch('/api/admin/users/contact', { method: 'PUT', body: { id: props.userId, ...contactForm } })
    editingContact.value = false
    await refresh()
  } catch (e) { contactErr.value = e?.data?.message || tt('cp.couldNotSave') }
  finally { contactBusy.value = false }
}

const resetBusy = ref(false); const resetResult = ref('')
async function resetPassword() {
  if (!confirm(tt('pp.resetConfirm', { name: p.value?.full_name }))) return
  resetBusy.value = true; resetResult.value = ''
  try {
    const r = await $fetch('/api/admin/users/reset-password', { method: 'POST', body: { id: props.userId } })
    resetResult.value = tt('pp.resetDone', { password: r.starting_password })
    await refresh()
  } catch (e) { contactErr.value = e?.data?.message || tt('pp.couldNotReset') }
  finally { resetBusy.value = false }
}

const editingHr = ref(false)
const hrForm = reactive({
  start_date: '', staff_number: '', kwsp_number: '', income_tax_number: '', bank_name: '',
  bank_account_number: '', has_kap_certificate: false, spouse_name: '', spouse_phone: '',
  spouse_relationship: '', guardian_name: '', guardian_phone: '', guardian_relationship: ''
})
const banks = ['Bank Negara', 'Maybank', 'CIMB', 'Public Bank', 'Hong Leong Bank', 'AmBank', 'OCBC', 'RHB Bank', 'Bank Islam', 'Affin Bank', 'Alliance Bank', 'Bank Muamalat', 'Standard Chartered', 'HSBC', 'Citibank']
const hrBusy = ref(false)
const hrErr = ref('')

watchEffect(() => {
  if (p.value && p.value.role !== 'PARENT') {
    hrForm.start_date = p.value.start_date ? new Date(p.value.start_date).toISOString().split('T')[0] : ''
    hrForm.staff_number = p.value.staff_number || ''
    hrForm.kwsp_number = p.value.kwsp_number || ''
    hrForm.income_tax_number = p.value.income_tax_number || ''
    hrForm.bank_name = p.value.bank_name || ''
    hrForm.bank_account_number = p.value.bank_account_number || ''
    hrForm.has_kap_certificate = p.value.has_kap_certificate || false
    hrForm.spouse_name = p.value.spouse_name || ''
    hrForm.spouse_phone = p.value.spouse_phone || ''
    hrForm.spouse_relationship = p.value.spouse_relationship || ''
    hrForm.guardian_name = p.value.guardian_name || ''
    hrForm.guardian_phone = p.value.guardian_phone || ''
    hrForm.guardian_relationship = p.value.guardian_relationship || ''
  }
})

async function saveHr() {
  hrErr.value = ''; hrBusy.value = true
  try {
    await $fetch('/api/admin/staff-hr', { method: 'PUT', body: { id: props.userId, ...hrForm } })
    editingHr.value = false
    await refresh()
  } catch (e) { hrErr.value = e?.data?.message || tt('cp.couldNotSave') }
  finally { hrBusy.value = false }
}

const editingChildren = ref(false)
const { data: allChildren } = await useFetch('/api/admin/children')
const { data: rooms } = await useFetch('/api/admin/classes')
// Only children at the parent's own branches (home, plus where their children are),
// narrowed by class. Ticked children hidden by the class filter stay ticked.
const linkRoom = ref('')
const parentBranches = computed(() => p.value?.branch_ids || [])
const linkable = computed(() => (allChildren.value || [])
  .filter((c) => !parentBranches.value.length || parentBranches.value.includes(c.centre_id))
  .filter((c) => !linkRoom.value || String(c.classroom_id) === String(linkRoom.value)))
const childBusy = ref(false)
const childErr = ref('')
const selectedChildIds = ref([])

watchEffect(() => {
  if (editingChildren.value && p.value?.children) {
    selectedChildIds.value = p.value.children.map(c => c.id)
  }
})

async function saveChildren() {
  childErr.value = ''; childBusy.value = true
  try {
    await $fetch('/api/admin/parent-children', {
      method: 'PUT',
      body: { parentId: props.userId, childIds: selectedChildIds.value, relationship: 'GUARDIAN' }
    })
    editingChildren.value = false
    await refresh()
  } catch (e) { childErr.value = e?.data?.message || tt('cp.couldNotSave') }
  finally { childBusy.value = false }
}
</script>

<template>
  <div class="fixed inset-0 bg-black/40 z-50 flex justify-end" @click.self="emit('close')">
    <aside class="w-full max-w-lg bg-white h-full overflow-y-auto shadow-xl">
      <header class="sticky top-0 bg-white border-b border-sc-n200 px-5 py-3 flex items-center gap-3 z-10">
        <span class="w-10 h-10 rounded-full bg-sc-orange-700 text-white grid place-items-center text-[12px] font-semibold shrink-0">
          {{ (p?.full_name || '?').split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase() }}
        </span>
        <div class="min-w-0">
          <h2 class="font-semibold text-sc-n900 truncate">{{ p?.full_name }}</h2>
          <p class="text-[12px] text-sc-n500">{{ p?.role ? tt('roleName.' + p.role) : '' }}</p>
        </div>
        <button class="sc-btn-secondary h-8 ml-auto" @click="emit('close')">{{ tt('common.close') }}</button>
      </header>

      <div v-if="pending" class="p-5 text-sc-n500">{{ tt('common.loading') }}</div>
      <div v-else-if="p" class="p-5 space-y-5">
        <section>
          <div class="flex items-center justify-between mb-2">
            <h3 class="font-semibold text-sc-n900">{{ tt('pp.contact') }}</h3>
            <button v-if="!editingContact" class="sc-btn-ghost text-[13px] px-2 h-8" @click="editingContact = true">{{ tt('common.edit') }}</button>
            <button v-else class="sc-btn-ghost text-[13px] px-2 h-8" @click="editingContact = false">{{ tt('common.cancel') }}</button>
          </div>

          <p v-if="contactErr" class="sc-chip-danger mb-2">{{ contactErr }}</p>

          <dl v-if="!editingContact" class="text-[13px] space-y-1">
            <div v-if="p.nickname" class="flex justify-between"><dt class="text-sc-n500">{{ tt('cp.nickname') }}</dt><dd>{{ p.nickname }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('common.email') }}</dt><dd>{{ p.email }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('common.phone') }}</dt><dd class="tnum">{{ p.phone || '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('common.status') }}</dt><dd>{{ tt('accStatus.' + p.status) }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('pp.lastSignedIn') }}</dt><dd>{{ d(p.last_login_at) }}</dd></div>
          </dl>
          <div v-else class="space-y-2">
            <div><label class="sc-label text-[12px]">{{ tt('common.name') }}</label><input v-model="contactForm.full_name" class="sc-input text-[13px] h-8" /></div>
            <div v-if="p.role !== 'PARENT'"><label class="sc-label text-[12px]">{{ tt('cp.nickname') }}</label><input v-model="contactForm.nickname" class="sc-input text-[13px] h-8" :placeholder="tt('pp.nicknamePlaceholder')" /></div>
            <div><label class="sc-label text-[12px]">{{ tt('pp.emailSignIn') }}</label><input v-model="contactForm.email" type="email" class="sc-input text-[13px] h-8" /></div>
            <div><label class="sc-label text-[12px]">{{ tt('common.phone') }}</label><input v-model="contactForm.phone" class="sc-input tnum text-[13px] h-8" /></div>
            <div class="flex gap-2 justify-end pt-2 border-t border-sc-n100">
              <button class="sc-btn-secondary text-[13px] h-8 px-3" @click="editingContact = false">{{ tt('common.cancel') }}</button>
              <button class="sc-btn-primary text-[13px] h-8 px-3" :disabled="contactBusy || !contactForm.full_name.trim() || !contactForm.email.trim()" @click="saveContact">{{ contactBusy ? tt('common.saving') : tt('common.save') }}</button>
            </div>
          </div>
          <p v-if="p.must_change_pw" class="sc-chip-warning mt-2">{{ tt('pp.invitationPending') }}</p>
          <p v-if="resetResult" class="sc-chip-success mt-2">{{ resetResult }}</p>
          <button v-if="!editingContact" class="sc-btn-ghost text-[13px] px-2 h-8 mt-2 text-sc-danger-700" :disabled="resetBusy" @click="resetPassword">
            {{ resetBusy ? tt('pp.resetting') : tt('pp.resetPassword') }}
          </button>
        </section>

        <section v-if="p.role !== 'PARENT'">
          <h3 class="font-semibold text-sc-n900 mb-2">{{ tt('cp.checkInCard') }}</h3>
          <p class="sc-hint mb-2">{{ tt('pp.staffCardHint') }}</p>
          <NfcAssign target-type="STAFF" :target-id="props.userId" :has-card="p.has_card" @changed="refresh" />
        </section>

        <section v-if="p.role !== 'PARENT'" class="border-t border-sc-n200 pt-5">
          <div class="flex items-center justify-between mb-3">
            <h3 class="font-semibold text-sc-n900">{{ tt('pp.employment') }}</h3>
            <button v-if="!editingHr" class="sc-btn-ghost text-[13px] px-2 h-8" @click="editingHr = true">{{ tt('common.edit') }}</button>
            <button v-else class="sc-btn-ghost text-[13px] px-2 h-8" @click="editingHr = false">{{ tt('common.cancel') }}</button>
          </div>

          <p v-if="hrErr" class="sc-chip-danger mb-3">{{ hrErr }}</p>

          <div v-if="!editingHr" class="space-y-3 text-[13px]">
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('pp.startDate') }}</dt><dd>{{ d(p.start_date) }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('pp.staffNumber') }}</dt><dd>{{ p.staff_number || '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('pp.kwsp') }}</dt><dd class="tnum">{{ p.kwsp_number || '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('pp.taxNumber') }}</dt><dd class="tnum">{{ p.income_tax_number || '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('fees.bank') }}</dt><dd>{{ p.bank_name || '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('pp.account') }}</dt><dd class="tnum">{{ p.bank_account_number || '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('pp.kapCert') }}</dt><dd>{{ p.has_kap_certificate ? '✓' : '—' }}</dd></div>

            <div v-if="p.spouse_name" class="mt-4 pt-3 border-t border-sc-n100">
              <p class="text-sc-n500 mb-2 text-[12px] font-medium">{{ tt('pp.spouseEmergency') }}</p>
              <div class="space-y-1"><div class="flex justify-between"><dt class="text-sc-n500">{{ tt('common.name') }}</dt><dd>{{ p.spouse_name }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('common.phone') }}</dt><dd class="tnum">{{ p.spouse_phone }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('cp.relationship') }}</dt><dd>{{ p.spouse_relationship }}</dd></div></div>
            </div>

            <div v-if="p.guardian_name" class="mt-4 pt-3 border-t border-sc-n100">
              <p class="text-sc-n500 mb-2 text-[12px] font-medium">{{ tt('pp.guardianEmergency') }}</p>
              <div class="space-y-1"><div class="flex justify-between"><dt class="text-sc-n500">{{ tt('common.name') }}</dt><dd>{{ p.guardian_name }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('common.phone') }}</dt><dd class="tnum">{{ p.guardian_phone }}</dd></div>
              <div class="flex justify-between"><dt class="text-sc-n500">{{ tt('cp.relationship') }}</dt><dd>{{ p.guardian_relationship }}</dd></div></div>
            </div>
          </div>

          <div v-else class="space-y-3">
            <div class="grid sm:grid-cols-2 gap-2">
              <div><label class="sc-label text-[12px]">{{ tt('pp.startDate') }}</label><input v-model="hrForm.start_date" type="date" class="sc-input text-[13px] h-8" /></div>
              <div><label class="sc-label text-[12px]">{{ tt('pp.staffNumber') }}</label><input v-model="hrForm.staff_number" class="sc-input text-[13px] h-8" /></div>
            </div>
            <div class="grid sm:grid-cols-2 gap-2">
              <div><label class="sc-label text-[12px]">{{ tt('pp.kwsp') }}</label><input v-model="hrForm.kwsp_number" class="sc-input tnum text-[13px] h-8" /></div>
              <div><label class="sc-label text-[12px]">{{ tt('pp.taxNumber') }}</label><input v-model="hrForm.income_tax_number" class="sc-input tnum text-[13px] h-8" /></div>
            </div>
            <div class="grid sm:grid-cols-2 gap-2">
              <div><label class="sc-label text-[12px]">{{ tt('fees.bank') }}</label><input v-model="hrForm.bank_name" class="sc-input text-[13px] h-8" list="hr-bank-list" />
                <datalist id="hr-bank-list"><option v-for="b in banks" :key="b" :value="b" /></datalist></div>
              <div><label class="sc-label text-[12px]">{{ tt('fees.accountNumber') }}</label><input v-model="hrForm.bank_account_number" class="sc-input tnum text-[13px] h-8" /></div>
            </div>
            <div><label class="flex items-center gap-2 text-[13px]"><input v-model="hrForm.has_kap_certificate" type="checkbox" class="w-4 h-4" /> {{ tt('pp.kapCertificate') }}</label></div>

            <div class="pt-3 border-t border-sc-n100">
              <p class="text-sc-n500 mb-2 text-[12px] font-medium">{{ tt('pp.spouseEmergency') }}</p>
              <div class="grid sm:grid-cols-2 gap-2">
                <div><label class="sc-label text-[12px]">{{ tt('common.name') }}</label><input v-model="hrForm.spouse_name" class="sc-input text-[13px] h-8" /></div>
                <div><label class="sc-label text-[12px]">{{ tt('common.phone') }}</label><input v-model="hrForm.spouse_phone" class="sc-input tnum text-[13px] h-8" /></div>
              </div>
              <div><label class="sc-label text-[12px]">{{ tt('cp.relationship') }}</label><input v-model="hrForm.spouse_relationship" class="sc-input text-[13px] h-8" /></div>
            </div>

            <div class="pt-3 border-t border-sc-n100">
              <p class="text-sc-n500 mb-2 text-[12px] font-medium">{{ tt('pp.guardianEmergency') }}</p>
              <div class="grid sm:grid-cols-2 gap-2">
                <div><label class="sc-label text-[12px]">{{ tt('common.name') }}</label><input v-model="hrForm.guardian_name" class="sc-input text-[13px] h-8" /></div>
                <div><label class="sc-label text-[12px]">{{ tt('common.phone') }}</label><input v-model="hrForm.guardian_phone" class="sc-input tnum text-[13px] h-8" /></div>
              </div>
              <div><label class="sc-label text-[12px]">{{ tt('cp.relationship') }}</label><input v-model="hrForm.guardian_relationship" class="sc-input text-[13px] h-8" /></div>
            </div>

            <div class="flex gap-2 justify-end pt-3 border-t border-sc-n100">
              <button class="sc-btn-secondary text-[13px] h-8 px-3" @click="editingHr = false">{{ tt('common.cancel') }}</button>
              <button class="sc-btn-primary text-[13px] h-8 px-3" :disabled="hrBusy" @click="saveHr">{{ hrBusy ? tt('common.saving') : tt('common.save') }}</button>
            </div>
          </div>
        </section>

        <section v-if="p.children.length || p.role === 'PARENT'" class="border-t border-sc-n200 pt-5">
          <div class="flex items-center justify-between mb-3">
            <h3 class="font-semibold text-sc-n900">{{ tt('pp.theirChildren') }}</h3>
            <button v-if="p.role === 'PARENT' && !editingChildren" class="sc-btn-ghost text-[13px] px-2 h-8" @click="editingChildren = true">{{ tt('common.edit') }}</button>
            <button v-else-if="p.role === 'PARENT'" class="sc-btn-ghost text-[13px] px-2 h-8" @click="editingChildren = false">{{ tt('common.cancel') }}</button>
          </div>

          <p v-if="childErr" class="sc-chip-danger mb-3">{{ childErr }}</p>

          <div v-if="!editingChildren">
            <ul v-if="p.children.length" class="space-y-2">
              <li v-for="k in p.children" :key="k.id" class="border border-sc-n200 rounded-md p-2.5">
                <div class="flex items-center gap-2 flex-wrap">
                  <strong class="text-sc-n900">{{ k.name }}</strong>
                  <span :class="k.classroom ? 'sc-chip-honey' : 'sc-chip-warning'">{{ k.classroom || tt('cp.pending') }}</span>
                  <span class="sc-chip-neutral">{{ tt('rel.' + k.relationship) }}</span>
                  <span v-if="k.is_billing" class="sc-chip-info">{{ tt('pp.billed') }}</span>
                  <span v-if="k.status==='PENDING'" class="sc-chip-warning">{{ tt('pp.awaitingPlacement') }}</span>
                </div>
                <div v-if="k.allergies" class="sc-chip-danger mt-1">⚠ {{ k.allergies }}</div>
              </li>
            </ul>
            <p v-else class="text-[13px] text-sc-n500">{{ tt('pp.noChildren') }}</p>
          </div>

          <div v-else class="space-y-2">
            <select v-model="linkRoom" class="sc-input h-9 text-[13px]" :aria-label="tt('common.classroom')">
              <option value="">{{ tt('common.allClassrooms') }}</option>
              <ClassOptions :rooms="rooms" :centre-ids="parentBranches" />
            </select>
            <div class="space-y-2 max-h-64 overflow-y-auto">
              <div v-if="!allChildren" class="text-[13px] text-sc-n500">{{ tt('common.loading') }}</div>
              <p v-else-if="!linkable.length" class="text-[13px] text-sc-n500">{{ linkRoom ? tt('people.noChildrenInClass') : tt('people.noChildrenAtBranch') }}</p>
              <label v-for="c in linkable" :key="c.id" class="flex items-center gap-2 p-2 rounded border cursor-pointer"
                     :class="selectedChildIds.includes(c.id) ? 'bg-sc-honey-50 border-sc-honey' : 'border-sc-n200'">
                <input type="checkbox" :value="c.id" v-model.number="selectedChildIds" class="w-4 h-4" />
                <span class="text-[13px]">{{ c.full_name }}</span>
                <span class="text-[12px] text-sc-n500 ml-auto">{{ parentBranches.length > 1 ? c.branch : (c.program ? tt('program.' + c.program) : '') }}</span>
              </label>
            </div>

            <div class="flex gap-2 justify-end pt-3 border-t border-sc-n100 mt-3">
              <button class="sc-btn-secondary text-[13px] h-8 px-3" @click="editingChildren = false">{{ tt('common.cancel') }}</button>
              <button class="sc-btn-primary text-[13px] h-8 px-3" :disabled="childBusy" @click="saveChildren">{{ childBusy ? tt('common.saving') : tt('common.save') }}</button>
            </div>
          </div>
        </section>

        <section v-if="p.classrooms.length">
          <h3 class="font-semibold text-sc-n900 mb-2">{{ tt('pp.classroomsTaught') }}</h3>
          <div class="flex flex-wrap gap-2"><span v-for="c in p.classrooms" :key="c" class="sc-chip-honey">{{ c }}</span></div>
        </section>

        <section v-if="p.invoices.length">
          <h3 class="font-semibold text-sc-n900 mb-2">{{ tt('pp.recentInvoices') }}</h3>
          <div class="overflow-x-auto"><table class="sc-table">
            <thead><tr><th>{{ tt('pp.invoice') }}</th><th>{{ tt('common.child') }}</th><th class="text-right">{{ tt('pp.total') }}</th><th>{{ tt('common.status') }}</th></tr></thead>
            <tbody>
              <tr v-for="(i,j) in p.invoices" :key="j">
                <td class="tnum">{{ i.invoice_no }}</td><td>{{ i.child }}</td>
                <td class="text-right tnum">{{ money(i.total) }}</td>
                <td><span :class="i.status==='PAID' ? 'sc-chip-success' : 'sc-chip-warning'">{{ tt('invStatus.' + i.status) }}</span></td>
              </tr>
            </tbody>
          </table></div>
        </section>

        <section v-if="p.memos.length">
          <h3 class="font-semibold text-sc-n900 mb-2">{{ tt('pp.recentNotes') }}</h3>
          <div v-for="(m,i) in p.memos" :key="i" class="border-l-2 border-sc-orange pl-2 mb-2">
            <span class="sc-chip-honey">{{ tt('memoType.' + m.type) }}</span>
            <span class="text-[12px] text-sc-n500"> · {{ m.child }}</span>
            <p class="text-[13px] text-sc-n700">{{ m.body }}</p>
          </div>
        </section>
      </div>
    </aside>
  </div>
</template>
