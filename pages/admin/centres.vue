<script setup>
const { t } = useLang()
definePageMeta({ title: 'nav.branches' })
const { user } = useAuth()
const isSuperAdmin = computed(() => user.value?.role === 'SUPER_ADMIN')

const { centres, refresh } = await useCentres()

const show = ref(false)
const editingId = ref(null) // null = adding
const busy = ref(false)
const err = ref('')
const ok = ref('')
const f = reactive({ name: '', code: '', address: '', phone: '', brand_color: '' })
// The logo is a file, so it travels separately from the fields above.
const logoFile = ref(null)
const logoPreview = ref('')
const presets = ['#EF7027', '#D9412B', '#E0559A', '#7B4FC9', '#2F6FD6', '#1E9AA8', '#2F9E6B', '#8A6A2F']
const shades = computed(() => brandShades(f.brand_color || DEFAULT_BRAND))
const complete = computed(() => editingId.value
  ? !!f.name.trim() && !!f.address.trim()
  : !!f.name.trim() && !!f.code.trim() && !!f.address.trim() && !!logoFile.value && !!f.brand_color)

function pickLogo(e) {
  const file = e.target.files?.[0]
  if (!file) return
  if (logoPreview.value.startsWith('blob:')) URL.revokeObjectURL(logoPreview.value)
  logoFile.value = file
  logoPreview.value = URL.createObjectURL(file)
}
// The code prefixes this branch's invoice numbers, so once it has prefixed one it is
// fixed — past numbers have to stay traceable to where they were issued.
const codeLocked = ref(false)
const lockedInvoices = ref(0)
const lockedCode = ref('')

// The logo preview holds the picked image in memory until its URL is revoked.
function releasePreview() { if (logoPreview.value.startsWith('blob:')) URL.revokeObjectURL(logoPreview.value) }
onUnmounted(releasePreview)

function openAdd() {
  releasePreview()
  editingId.value = null
  Object.assign(f, { name: '', code: '', address: '', phone: '', brand_color: '' })
  logoFile.value = null; logoPreview.value = ''
  codeLocked.value = false
  err.value = ''; show.value = true
}
function openEdit(c) {
  releasePreview()
  editingId.value = c.id
  Object.assign(f, { name: c.name, code: c.code, address: c.address || '', phone: c.phone || '', brand_color: c.brand_color || '' })
  logoFile.value = null
  logoPreview.value = c.logo_file_id ? `/api/files/${c.logo_file_id}` : ''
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
      if (f.brand_color) body.brand_color = f.brand_color
      await $fetch('/api/admin/centres/update', { method: 'PUT', body })
      if (logoFile.value) {
        const fd = new FormData()
        fd.append('centreId', String(editingId.value))
        fd.append('logo', logoFile.value)
        await $fetch('/api/admin/centres/logo', { method: 'POST', body: fd })
      }
    } else {
      const fd = new FormData()
      for (const [k, v] of Object.entries(f)) fd.append(k, v)
      fd.append('logo', logoFile.value)
      await $fetch('/api/admin/centres', { method: 'POST', body: fd })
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
      <div class="sc-card p-6 w-full max-w-lg space-y-3 max-h-[90vh] overflow-y-auto">
        <h2 class="text-lg font-semibold">{{ editingId ? t('centres.edit') : t('centres.add') }}</h2>
        <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>
        <div class="grid sm:grid-cols-2 gap-3">
          <div>
            <label class="sc-label" for="bn">{{ t('centres.branchName') }}</label>
            <input id="bn" v-model="f.name" class="sc-input" :placeholder="t('centres.namePlaceholder')" />
          </div>
          <div>
            <label class="sc-label" for="bc">{{ t('centres.code') }}</label>
            <input id="bc" v-model="f.code" class="sc-input uppercase" :disabled="codeLocked" maxlength="15"
                   :title="codeLocked ? t('centres.codeLockedWhy', { code: lockedCode, n: lockedInvoices }) : ''"
                   placeholder="KPKM" />
            <p class="sc-hint mt-1">
              {{ codeLocked ? t('centres.codeLockedWhy', { code: lockedCode, n: lockedInvoices }) : t('centres.codeHint') }}
            </p>
          </div>
          <div class="sm:col-span-2">
            <label class="sc-label" for="ba">{{ t('centres.address') }}</label>
            <textarea id="ba" v-model="f.address" rows="2" class="sc-input h-auto py-2" />
            <p class="sc-hint mt-1">{{ t('centres.addressHint') }}</p>
          </div>
          <div>
            <label class="sc-label" for="bp">{{ t('centres.phone') }}</label>
            <input id="bp" v-model="f.phone" class="sc-input tnum" />
          </div>
          <div class="sm:col-span-2">
            <span class="sc-label">{{ t('centres.logo') }}</span>
            <div class="flex items-center gap-3">
              <div class="w-24 h-16 rounded-md border border-sc-n200 bg-sc-n50 grid place-items-center overflow-hidden shrink-0">
                <img v-if="logoPreview" :src="logoPreview" alt="" class="max-w-full max-h-full object-contain" />
                <span v-else class="text-sc-n300 text-xl">⌂</span>
              </div>
              <label class="sc-btn-secondary cursor-pointer">
                {{ logoPreview ? t('centres.changeLogo') : t('centres.chooseLogo') }}
                <input type="file" accept="image/png,image/jpeg,image/webp" class="sr-only" @change="pickLogo" />
              </label>
            </div>
            <p class="sc-hint mt-1">{{ t('centres.logoHint') }}</p>
          </div>
          <div class="sm:col-span-2">
            <span class="sc-label">{{ t('centres.colour') }}</span>
            <div class="flex items-center gap-2 flex-wrap">
              <button v-for="c in presets" :key="c" type="button" :aria-label="c" :title="c"
                      class="w-8 h-8 rounded-full border-2 transition-transform"
                      :class="f.brand_color.toUpperCase() === c ? 'border-sc-n900 scale-110' : 'border-white shadow'"
                      :style="{ background: c }" @click="f.brand_color = c" />
              <input v-model="f.brand_color" type="color" class="w-10 h-8 rounded cursor-pointer border border-sc-n300"
                     :aria-label="t('centres.colour')" />
              <span class="text-[12px] text-sc-n500 tnum uppercase">{{ f.brand_color }}</span>
            </div>
            <p class="sc-hint mt-1">{{ t('centres.colourHint') }}</p>
            <div v-if="f.brand_color" class="mt-2 flex items-center gap-3 p-2 rounded-md border border-sc-n200">
              <span class="text-[12px] text-sc-n500">{{ t('centres.preview') }}</span>
              <span class="h-8 px-3 rounded-md text-sm font-medium grid place-items-center text-white"
                    :style="{ background: shades[700] }">{{ t('centres.previewButton') }}</span>
              <span class="px-3 py-1.5 text-sm font-medium border-l-2"
                    :style="{ background: shades[50], color: shades[700], borderColor: shades.base }">{{ t('centres.previewLink') }}</span>
            </div>
          </div>
        </div>
        <p v-if="!editingId" class="sc-hint">{{ t('centres.required') }} {{ t('centres.opensClosed') }}</p>
        <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
          <button class="sc-btn-secondary" @click="show = false">{{ t('common.cancel') }}</button>
          <button class="sc-btn-primary" :disabled="busy || !complete" @click="save">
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
              <div class="flex items-center gap-3">
                <img v-if="c.logo_file_id" :src="`/api/files/${c.logo_file_id}`" alt="" class="h-8 w-12 object-contain shrink-0" />
                <div>
                  <div class="flex items-center gap-1.5">
                    <span v-if="c.brand_color" class="w-3 h-3 rounded-full shrink-0" :style="{ background: c.brand_color }" :title="c.brand_color" />
                    {{ c.name }}
                  </div>
                  <div v-if="c.address || c.phone" class="text-[12px] text-sc-n500 font-normal">
                    {{ [c.address, c.phone].filter(Boolean).join(' · ') }}
                  </div>
                </div>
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
