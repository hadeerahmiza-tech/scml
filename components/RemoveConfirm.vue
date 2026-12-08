<script setup>
/**
 * The confirmation for a permanent removal.
 *
 * "Permanently" on a button is a word nobody can check, so this asks the server what the
 * removal would destroy and lists it item by item — three invoices totalling RM 1,450,
 * forty-seven attendance days — before anyone can type a reason and press the button.
 *
 * Where the record carries billing or safeguarding history a branch admin is not offered
 * the button at all: they are told why, and pointed at Deactivate, which keeps everything
 * and can be undone.
 */
const props = defineProps({
  entity: { type: String, required: true }, // 'child' | 'user'
  id: { type: Number, required: true },
  name: { type: String, default: '' },
})
const emit = defineEmits(['close', 'removed', 'deactivate'])
const { t } = useLang()
const { user } = useAuth()
const isSuper = computed(() => user.value?.role === 'SUPER_ADMIN')

const impact = ref(null)
const loading = ref(true)
const err = ref('')
const reason = ref('')
const busy = ref(false)

onMounted(async () => {
  try {
    impact.value = await $fetch('/api/admin/removal-impact', {
      query: { entity: props.entity, id: props.id },
    })
  } catch (e) { err.value = e?.data?.message || t('removal.couldNotLoad') }
  finally { loading.value = false }
})

const label = computed(() => impact.value?.label || props.name)
const money = (n) => 'RM ' + Number(n || 0).toFixed(2)

/** The attached records, in the order a person would want to hear about them. */
const lines = computed(() => {
  const i = impact.value
  if (!i) return []
  const c = i.counts || {}
  const out = []
  const add = (key, n, vars) => { if (n > 0) out.push(t(`removal.${key}`, { n, ...vars })) }
  if (props.entity === 'child') {
    add('invoices', c.invoices, { amount: money(i.billed_total) })
    add('payments', c.payments, { amount: money(i.paid_total) })
    add('incidents', c.incidents)
    add('attendance', c.attendance)
    add('careLogs', c.careLogs)
    add('observations', c.observations)
    add('memos', c.memos)
    add('photos', c.photos)
    add('guardians', c.guardians)
    add('feePlans', c.feePlans)
  } else {
    add('guardianships', c.guardianships)
    add('announcements', c.announcements)
    add('userMemos', c.memos)
    add('wellness', c.wellness)
    add('notifications', c.notifications)
  }
  return out
})

const blocked = computed(() => !!impact.value?.needs_super_admin && !isSuper.value)

async function remove() {
  if (reason.value.trim().length < 5) return
  err.value = ''; busy.value = true
  try {
    const path = props.entity === 'child' ? '/api/admin/children/remove' : '/api/admin/users/remove'
    await $fetch(path, { method: 'POST', body: { id: props.id, reason: reason.value.trim() } })
    emit('removed', label.value)
  } catch (e) { err.value = e?.data?.message || t('removal.couldNotRemove') }
  finally { busy.value = false }
}
</script>

<template>
  <div class="fixed inset-0 bg-black/40 grid place-items-center p-4 z-[60]" @click.self="emit('close')">
    <div class="sc-card sc-modal p-5 w-full max-w-lg space-y-3">
      <h2 class="text-lg font-semibold text-sc-danger-700">
        {{ entity === 'child' ? t('removal.titleChild', { name: label }) : t('removal.titleUser', { name: label }) }}
      </h2>

      <p v-if="loading" class="sc-hint">{{ t('removal.checking') }}</p>
      <p v-else-if="err && !impact" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>

      <template v-else-if="impact">
        <p v-if="impact.deactivated" class="sc-chip-neutral inline-block">{{ t('removal.alreadyDeactivated') }}</p>

        <!-- Withheld: billing or safeguarding history, and the viewer is a branch admin. -->
        <template v-if="blocked">
          <p class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3 text-[13px]">
            ⚠ {{ entity === 'child' ? t('removal.notYoursChild') : t('removal.notYoursUser') }}
          </p>
          <ul class="text-[13px] text-sc-n700 list-disc pl-5 space-y-0.5">
            <li v-for="l in lines" :key="l">{{ l }}</li>
          </ul>
          <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200">
            <button class="sc-btn-secondary" @click="emit('close')">{{ t('removal.keep') }}</button>
            <button class="sc-btn-primary" @click="emit('deactivate')">{{ t('removal.deactivateInstead') }}</button>
          </div>
        </template>

        <template v-else>
          <p v-if="impact.clean && !lines.length" class="text-[13px] text-sc-n700">{{ t('removal.nothingAttached') }}</p>
          <template v-else>
            <p class="text-[13px] font-medium text-sc-n900">{{ t('removal.willDestroy') }}</p>
            <ul class="text-[13px] text-sc-n700 list-disc pl-5 space-y-0.5">
              <li v-for="l in lines" :key="l">{{ l }}</li>
            </ul>
          </template>

          <p class="sc-hint">
            {{ entity === 'child' ? t('removal.deactivateIsNormal') : t('removal.deactivateIsNormalUser') }}
          </p>

          <div>
            <label class="sc-label" for="rm-reason">{{ t('removal.reason') }}</label>
            <input id="rm-reason" v-model="reason" class="sc-input" :placeholder="t('removal.reasonPlaceholder')" />
            <p class="sc-hint mt-1">{{ t('removal.reasonHint') }}</p>
          </div>

          <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>

          <div class="flex gap-2 justify-end pt-2 border-t border-sc-n200 flex-wrap">
            <button class="sc-btn-secondary" @click="emit('close')">{{ t('removal.keep') }}</button>
            <button class="sc-btn-ghost" @click="emit('deactivate')">{{ t('removal.deactivateInstead') }}</button>
            <button class="sc-btn-danger" :disabled="busy || reason.trim().length < 5" @click="remove">
              {{ busy ? t('removal.removing') : t('removal.confirm') }}
            </button>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>
