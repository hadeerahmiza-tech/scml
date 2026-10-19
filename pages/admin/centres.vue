<script setup>
const { t } = useLang()
definePageMeta({ title: 'Branches' })
const { user } = useAuth()
const isSuperAdmin = computed(() => user.value?.role === 'SUPER_ADMIN')

const { centres, refresh } = await useCentres()

const show = ref(false)
const editingId = ref(null) // null = adding
const busy = ref(false)
const err = ref('')
const ok = ref('')
const f = reactive({ name: '', code: '', address: '', phone: '' })
// The code prefixes this branch's invoice numbers, so once it has prefixed one it is
// fixed — past numbers have to stay traceable to where they were issued.
const codeLocked = ref(false)
const lockedInvoices = ref(0)
const lockedCode = ref('')

function openAdd() {
  editingId.value = null
  Object.assign(f, { name: '', code: '', address: '', phone: '' })
  codeLocked.value = false
  err.value = ''; show.value = true
}
function openEdit(c) {
  editingId.value = c.id
  Object.assign(f, { name: c.name, code: c.code, address: c.address || '', phone: c.phone || '' })
  codeLocked.value = !!c.code_locked
  lockedInvoices.value = c.invoices
  lockedCode.value = c.code
  err.value = ''; show.value = true
}

async function save() {
  err.value = ''; ok.value = ''; busy.value = true
  try {
    if (editingId.value) {
      const body = { id: editingId.value, name: f.name, address: f.address, phone: f.phone }
      // Sending an unchanged code is refused once it is locked, so leave it out entirely.
      if (!codeLocked.value) body.code = f.code
      await $fetch('/api/admin/centres/update', { method: 'PUT', body })
    } else {
      await $fetch('/api/admin/centres', { method: 'POST', body: { ...f } })
      ok.value = t('centres.opensClosed')
    }
    show.value = false
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('centres.couldNotSave') }
  finally { busy.value = false }
}

const toggleBusy = ref(null)
async function toggleOpen(c) {
  const msg = c.is_active ? t('centres.closeConfirm', { name: c.name }) : t('centres.reopenConfirm', { name: c.name })
  if (!confirm(msg)) return
  err.value = ''; ok.value = ''; toggleBusy.value = c.id
  try {
    await $fetch('/api/admin/centres/update', { method: 'PUT', body: { id: c.id, is_active: !c.is_active } })
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('centres.couldNotSave') }
  finally { toggleBusy.value = null }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center gap-3 flex-wrap">
      <h1 class="text-xl font-semibold">{{ t('centres.title') }}</h1>
      <span class="sc-chip-neutral">{{ centres.length }}</span>
      <button v-if="isSuperAdmin" class="sc-btn-primary ml-auto" @click="openAdd">+ {{ t('centres.add') }}</button>
    </div>

    <p v-if="!isSuperAdmin" class="sc-card border-sc-info bg-[#E7F1F4] text-sc-info-700 p-3 text-[13px]">
      ℹ {{ t('centres.readOnly') }}
    </p>
    <p v-if="ok" class="sc-card border-sc-success-700 bg-[#E8F5EF] text-sc-success-700 p-3">✓ {{ ok }}</p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <div v-if="show" class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-50" @click.self="show = false">
      <div class="sc-card p-6 w-full max-w-lg space-y-3">
        <h2 class="text-lg font-semibold">{{ editingId ? t('centres.edit') : t('centres.add') }}</h2>
        <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>
        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label class="sc-label" for="bn">{{ t('centres.branchName') }}</label>
            <input id="bn" v-model="f.name" class="sc-input" placeholder="e.g. Wisma Tani (KPKM)" />
          </div>
          <div>
            <label class="sc-label" for="bc">{{ t('centres.code') }}</label>
            <input id="bc" v-model="f.code" class="sc-input uppercase" :disabled="codeLocked" maxlength="8"
                   :title="codeLocked ? t('centres.codeLockedWhy', { code: lockedCode, n: lockedInvoices }) : ''"
                   placeholder="KPKM" />
            <p class="sc-hint mt-1">
              {{ codeLocked ? t('centres.codeLockedWhy', { code: lockedCode, n: lockedInvoices }) : t('centres.codeHint') }}
            </p>
          </div>
          <div class="sm:col-span-2">
            <label class="sc-label" for="ba">{{ t('centres.address') }}</label>
            <textarea id="ba" v-model="f.address" rows="2" class="sc-input h-auto py-2" />
          </div>
          <div>
            <label class="sc-label" for="bp">{{ t('centres.phone') }}</label>
            <input id="bp" v-model="f.phone" class="sc-input tnum" />
          </div>
        </div>
        <p v-if="!editingId" class="sc-hint">{{ t('centres.opensClosed') }}</p>
        <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
          <button class="sc-btn-secondary" @click="show = false">{{ t('common.cancel') }}</button>
          <button class="sc-btn-primary" :disabled="busy || !f.name.trim() || (!editingId && !f.code.trim())" @click="save">
            {{ busy ? t('common.saving') : editingId ? t('common.save') : t('centres.add') }}
          </button>
        </div>
      </div>
    </div>

    <div class="sc-card overflow-x-auto">
      <table class="sc-table">
        <thead>
          <tr>
            <th>{{ t('centres.branchName') }}</th>
            <th>{{ t('centres.code') }}</th>
            <th class="text-right">{{ t('centres.colChildren') }}</th>
            <th class="text-right">{{ t('centres.colClassrooms') }}</th>
            <th class="text-right">{{ t('centres.colStaff') }}</th>
            <th>{{ t('common.status') }}</th>
            <th v-if="isSuperAdmin"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in centres" :key="c.id" :class="!c.is_active && 'opacity-70'">
            <td class="font-medium text-sc-n900">
              {{ c.name }}
              <div v-if="c.address || c.phone" class="text-[12px] text-sc-n500 font-normal">
                {{ [c.address, c.phone].filter(Boolean).join(' · ') }}
              </div>
            </td>
            <td class="whitespace-nowrap">
              <span class="sc-chip-neutral tnum">{{ c.code }}</span>
              <span v-if="c.code_locked" class="text-[12px] text-sc-n500 ml-1 cursor-help"
                    :title="t('centres.codeLockedWhy', { code: c.code, n: c.invoices })">🔒 {{ t('centres.codeLocked') }}</span>
            </td>
            <td class="text-right tnum">{{ c.children }}</td>
            <td class="text-right tnum">{{ c.classrooms }}</td>
            <td class="text-right tnum">{{ c.staff }}</td>
            <td>
              <span :class="c.is_active ? 'sc-chip-success' : 'sc-chip-neutral'">
                {{ c.is_active ? t('centres.open') : t('centres.closed') }}
              </span>
            </td>
            <td v-if="isSuperAdmin" class="text-right whitespace-nowrap">
              <button class="sc-btn-ghost h-8 px-2 text-[12px]" @click="openEdit(c)">✎ {{ t('common.edit') }}</button>
              <button class="sc-btn-ghost h-8 px-2 text-[12px]" :disabled="toggleBusy === c.id"
                      :class="c.is_active ? 'text-sc-danger-700' : 'text-sc-success-700'" @click="toggleOpen(c)">
                {{ c.is_active ? t('centres.closeBranch') : t('centres.reopenBranch') }}
              </button>
            </td>
          </tr>
          <tr v-if="!centres.length">
            <td :colspan="isSuperAdmin ? 7 : 6" class="text-center py-10 text-sc-n500">{{ t('centres.none') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
