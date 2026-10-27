<script setup>
const { t } = useLang()
definePageMeta({ title: 'nav.greetings' })
const { user } = useAuth()
// Every branch's kiosk shows these, so only a super admin changes them.
const iAmSuper = computed(() => user.value?.role === 'SUPER_ADMIN')
const { data: rows, refresh } = await useFetch('/api/admin/greetings')
const show = ref(false); const busy = ref(false); const err = ref('')
const f = reactive({ text: '', category: 'GENERAL' })
const categories = computed(() => [
  ['GENERAL', t('greetings.catAnytime')],
  ['MORNING', t('greetings.catMorning')],
  ['AFTERNOON', t('greetings.catAfternoon')],
  ['EVENING', t('greetings.catEvening')],
])

async function add() {
  err.value = ''; busy.value = true
  try {
    await $fetch('/api/admin/greetings', { method: 'POST', body: { ...f } })
    f.text = ''; show.value = false
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('greetings.couldNotSave') }
  finally { busy.value = false }
}
async function toggle(g) { await $fetch('/api/admin/greetings/toggle', { method: 'POST', body: { id: g.id, active: !g.active } }); await refresh() }
async function remove(g) {
  if (!confirm(t('greetings.removeConfirm'))) return
  await $fetch('/api/admin/greetings/delete', { method: 'POST', body: { id: g.id } }); await refresh()
}
const catLabel = computed(() => Object.fromEntries(categories.value))
</script>

<template>
  <div class="space-y-4 max-w-3xl">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">{{ t('greetings.title') }}</h1>
      <span class="sc-chip-neutral">{{ rows?.length || 0 }}</span>
      <button v-if="iAmSuper" class="sc-btn-primary ml-auto" @click="show = !show">{{ show ? t('common.close') : '+ ' + t('greetings.addMessage') }}</button>
    </div>
    <p class="sc-hint">
      {{ t('greetings.hintPre') }} <code>{name}</code> {{ t('greetings.hintNameFor') }} <code>{temp}</code> {{ t('greetings.hintTempReading') }}
      {{ t('greetings.hintExample') }}
    </p>

    <p v-if="!iAmSuper" class="sc-card border-sc-info bg-[#E7F1F4] text-sc-info-700 p-3 text-[13px]">
      ℹ {{ t('greetings.superOnly') }}
    </p>
    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section v-if="show && iAmSuper" class="sc-card p-4 space-y-3">
      <div>
        <label class="sc-label" for="gt">{{ t('greetings.messageLabel') }}</label>
        <input id="gt" v-model="f.text" class="sc-input" :placeholder="t('greetings.messagePlaceholder')" />
      </div>
      <div>
        <span class="sc-label">{{ t('greetings.whenLabel') }}</span>
        <div class="flex gap-2">
          <button v-for="c in categories" :key="c[0]" type="button"
                  class="px-3 py-1.5 rounded-full text-[13px] border"
                  :class="f.category===c[0] ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'border-sc-n300'"
                  @click="f.category = c[0]">{{ c[1] }}</button>
        </div>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.text.trim()" @click="add">{{ t('common.save') }}</button>
    </section>

    <div class="space-y-2">
      <div v-for="g in rows" :key="g.id" class="sc-card p-3 flex items-center gap-3" :class="!g.active && 'opacity-50'">
        <span class="sc-chip-honey shrink-0">{{ catLabel[g.category] }}</span>
        <span class="text-[14px] text-sc-n900 flex-1">{{ g.text }}</span>
        <template v-if="iAmSuper">
          <button class="sc-btn-ghost h-8" @click="toggle(g)">{{ g.active ? t('greetings.disable') : t('greetings.enable') }}</button>
          <button class="sc-btn-ghost h-8 text-sc-danger-700" @click="remove(g)">{{ t('greetings.delete') }}</button>
        </template>
      </div>
      <div v-if="!rows?.length" class="sc-card p-10 text-center text-sc-n500">{{ t('greetings.noMessages') }}</div>
    </div>
  </div>
</template>
