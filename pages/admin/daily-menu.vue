<script setup>
const { t } = useLang()
definePageMeta({ title: 'nav.dailyMenu' })
const { centres, multi: multiBranch } = await useCentres()
// Always one branch: with none picked the list mixed every branch's menus together.
const centreId = ref(centres.value?.[0]?.id ?? '')

const date = ref(malaysiaToday())
const { data: rows, refresh } = await useFetch('/api/admin/daily-menu', {
  query: computed(() => ({ date: date.value, centre_id: centreId.value || undefined })),
})
const busy = ref(false); const err = ref('')
const show = ref(false)
const f = reactive({ meal_slot: 'BREAKFAST', description: '' })

const slots = computed(() => [
  ['BREAKFAST', t('dailyMenu.breakfast')],
  ['MORNING_SNACK', t('dailyMenu.morningSnack')],
  ['LUNCH', t('dailyMenu.lunch')],
  ['AFTERNOON_SNACK', t('dailyMenu.afternoonSnack')],
  ['DINNER', t('dailyMenu.dinner')],
])
const slotLabel = computed(() => Object.fromEntries(slots.value))
const slotIcon = { BREAKFAST: '☀', MORNING_SNACK: '🍌', LUNCH: '🍚', AFTERNOON_SNACK: '🍪', DINNER: '🌙' }

const usedSlots = computed(() => new Set((rows.value || []).map(r => r.meal_slot)))
const availableSlots = computed(() => slots.value.filter(([k]) => !usedSlots.value.has(k)))

async function save() {
  err.value = ''; busy.value = true
  try {
    await $fetch('/api/admin/daily-menu', { method: 'POST', body: { date: date.value, centre_id: centreId.value, ...f } })
    f.description = ''; show.value = false
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('dailyMenu.couldNotSave') }
  finally { busy.value = false }
}

async function remove(row) {
  if (!confirm(t('dailyMenu.removeConfirm'))) return
  await $fetch('/api/admin/daily-menu/delete', { method: 'POST', body: { id: row.id } })
  await refresh()
}

function openAdd() {
  if (availableSlots.value.length) f.meal_slot = availableSlots.value[0][0]
  show.value = true
}
</script>

<template>
  <div class="space-y-4 max-w-3xl">
    <div class="flex items-center gap-3 flex-wrap">
      <h1 class="text-xl font-semibold">{{ t('dailyMenu.title') }}</h1>
      <span class="sc-chip-neutral">{{ rows?.length || 0 }}</span>
      <button v-if="availableSlots.length && centreId" class="sc-btn-primary ml-auto" @click="openAdd">{{ show ? t('common.close') : '+ ' + t('dailyMenu.addMenu') }}</button>
    </div>
    <p class="sc-hint">{{ t('dailyMenu.hint') }}</p>

    <div class="flex items-center gap-3 flex-wrap">
      <div v-if="multiBranch" class="flex items-center gap-2">
        <label class="sc-label mb-0" for="menu-branch">{{ t('centres.branch') }}</label>
        <select id="menu-branch" v-model="centreId" class="sc-input w-auto">
          <option v-for="c in centres" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </div>
      <div class="flex items-center gap-2">
        <label class="sc-label mb-0" for="menu-date">{{ t('common.date') }}</label>
        <input id="menu-date" v-model="date" type="date" class="sc-input w-auto" />
      </div>
    </div>

    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section v-if="show" class="sc-card p-4 space-y-3">
      <div>
        <span class="sc-label">{{ t('dailyMenu.mealSlot') }}</span>
        <div class="flex gap-2 flex-wrap">
          <button v-for="s in availableSlots" :key="s[0]" type="button"
                  class="px-3 py-1.5 rounded-full text-[13px] border"
                  :class="f.meal_slot === s[0] ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'border-sc-n300'"
                  @click="f.meal_slot = s[0]">{{ slotIcon[s[0]] }} {{ s[1] }}</button>
        </div>
      </div>
      <div>
        <label class="sc-label" for="dm-desc">{{ t('dailyMenu.whatServed') }}</label>
        <textarea id="dm-desc" v-model="f.description" class="sc-input" rows="2" :placeholder="t('dailyMenu.placeholder')"></textarea>
      </div>
      <div class="flex gap-2">
        <button class="sc-btn-primary" :disabled="busy || !f.description.trim()" @click="save">{{ t('common.save') }}</button>
        <button class="sc-btn-secondary" @click="show = false">{{ t('common.cancel') }}</button>
      </div>
    </section>

    <div class="space-y-2">
      <div v-for="row in rows" :key="row.id" class="sc-card p-3 flex items-start gap-3">
        <span class="text-lg mt-0.5">{{ slotIcon[row.meal_slot] }}</span>
        <div class="flex-1 min-w-0">
          <span class="sc-chip-honey shrink-0">{{ slotLabel[row.meal_slot] }}</span>
          <p class="text-[14px] text-sc-n900 mt-1 whitespace-pre-line">{{ row.description }}</p>
        </div>
        <button class="sc-btn-ghost h-8 text-sc-danger-700 shrink-0" @click="remove(row)">{{ t('common.remove') }}</button>
      </div>
      <div v-if="!rows?.length" class="sc-card p-10 text-center text-sc-n500">{{ t('dailyMenu.noMenu') }}</div>
    </div>
  </div>
</template>
