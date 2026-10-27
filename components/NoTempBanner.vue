<script setup>
/**
 * "These children checked in without a temperature" — with a box to take each reading on
 * the spot. A reading from the card reader clears the flag too; the list re-checks while
 * anyone is still waiting.
 *
 * Emits `update:ids` with the flagged child ids, so a page can mark them in its own list.
 */
const props = defineProps({
  date: { type: String, default: '' },
  classroomId: { type: [Number, String], default: '' },
  /** Only this child, for a screen about one child. */
  childId: { type: [Number, String], default: '' },
})
const emit = defineEmits(['update:ids', 'saved'])
const { t } = useLang()

const query = computed(() => ({ date: props.date || undefined, classroomId: props.classroomId || undefined }))
const { data: all, refresh } = await useFetch('/api/staff/no-temp', { query, default: () => [] })
const rows = computed(() => (all.value || []).filter((r) => !props.childId || r.child_id === Number(props.childId)))
watch(rows, (r) => emit('update:ids', new Set((r || []).map((x) => x.child_id))), { immediate: true })

// While anyone is flagged, look again now and then so a card tap at the reader clears it.
let timer = null
function poll() { if (document.visibilityState === 'visible') refresh() }
onMounted(() => { timer = setInterval(() => { if (rows.value?.length) poll() }, 15000) })
onUnmounted(() => clearInterval(timer))

const draft = reactive({})
const busy = ref(null)
const err = ref('')
async function save(r) {
  err.value = ''; busy.value = r.attendance_id
  try {
    const res = await $fetch('/api/staff/temperature', {
      method: 'POST', body: { attendanceId: r.attendance_id, celsius: draft[r.attendance_id] },
    })
    delete draft[r.attendance_id]
    emit('saved', { ...res, child: { display_name: r.name } })
    await refresh()
  } catch (e) { err.value = e?.data?.message || t('noTemp.couldNotSave') }
  finally { busy.value = null }
}
</script>

<template>
  <section v-if="rows?.length" class="sc-card border-sc-warning-700 bg-sc-honey-50 p-3 space-y-2">
    <p class="text-[13px] font-medium text-sc-warning-700">🌡 {{ t('noTemp.title', { n: rows.length }) }}</p>
    <p class="sc-hint">{{ t('noTemp.hint') }}</p>
    <p v-if="err" class="text-[13px] text-sc-danger-700">⚠ {{ err }}</p>
    <div class="flex flex-wrap gap-2">
      <div v-for="r in rows" :key="r.attendance_id" class="flex items-center gap-1.5 bg-white border border-sc-n200 rounded-md pl-2 pr-1 py-1">
        <span class="text-[13px] font-medium text-sc-n900">{{ r.name }}</span>
        <span v-if="r.classroom" class="text-[11px] text-sc-n500">{{ r.classroom }}</span>
        <input v-model="draft[r.attendance_id]" inputmode="decimal" placeholder="36.6"
               class="sc-input h-8 w-20 tnum text-[13px]" :aria-label="t('noTemp.readingFor', { name: r.name })"
               @keyup.enter="draft[r.attendance_id] && save(r)" />
        <button class="sc-btn-primary h-8 px-2 text-[12px]" :disabled="busy === r.attendance_id || !draft[r.attendance_id]" @click="save(r)">
          {{ t('common.save') }}
        </button>
      </div>
    </div>
  </section>
</template>
