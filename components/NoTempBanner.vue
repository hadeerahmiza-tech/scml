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
  /** Only these children — the ones picked on the page. */
  childIds: { type: Array, default: null },
  /**
   * False until the page knows whose day it is about — a class or a child chosen. Without
   * it the list would name children from every class before the teacher has picked theirs.
   * The ids are still emitted, so a page can mark children in its own list.
   */
  show: { type: Boolean, default: true },
})
const emit = defineEmits(['update:ids', 'saved'])
const { t } = useLang()

const query = computed(() => ({ date: props.date || undefined, classroomId: props.classroomId || undefined }))
const { data: all, refresh } = await useFetch('/api/staff/no-temp', { query, default: () => [] })
const rows = computed(() => !props.show ? [] : (all.value || [])
  .filter((r) => !props.childId || r.child_id === Number(props.childId))
  .filter((r) => !props.childIds || props.childIds.map(Number).includes(r.child_id)))
watch(all, (r) => emit('update:ids', new Set((r || []).map((x) => x.child_id))), { immediate: true })

// While anyone is flagged, look again now and then so a card tap at the reader clears it.
let timer = null
function poll() { if (document.visibilityState === 'visible') refresh() }
onMounted(() => { timer = setInterval(() => { if (all.value?.length) poll() }, 15000) })
onUnmounted(() => clearInterval(timer))

const draft = reactive({})
const busy = ref(null)
const err = ref('')
const { confirmTemp } = useTempCheck()
async function save(r) {
  const v = draft[r.attendance_id]
  if (!(await confirmTemp(v))) { delete draft[r.attendance_id]; return }
  err.value = ''; busy.value = r.attendance_id
  try {
    const res = await $fetch('/api/staff/temperature', {
      method: 'POST', body: { attendanceId: r.attendance_id, celsius: v, outOfRangeOk: tempOutOfRange(v) },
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
    <p v-if="rows.some((r) => tempWrong(draft[r.attendance_id]))" class="text-[13px] text-sc-danger-700">⚠ {{ t('kiosk.tempRange') }}</p>
    <div class="flex flex-wrap gap-2">
      <div v-for="r in rows" :key="r.attendance_id" class="flex items-center gap-1.5 bg-white border border-sc-n200 rounded-md pl-2 pr-1 py-1">
        <span class="text-[13px] font-medium text-sc-n900">{{ r.name }}</span>
        <span v-if="r.classroom" class="text-[11px] text-sc-n500">{{ r.classroom }}</span>
        <input v-model="draft[r.attendance_id]" inputmode="decimal" placeholder="36.6"
               class="sc-input h-8 w-20 tnum text-[13px]" :aria-label="t('noTemp.readingFor', { name: r.name })"
               :class="tempWrong(draft[r.attendance_id]) && 'border-sc-danger-700'" :aria-invalid="tempWrong(draft[r.attendance_id])"
               :title="tempWrong(draft[r.attendance_id]) ? t('kiosk.tempRange') : undefined"
               @keyup.enter="tempValid(draft[r.attendance_id]) && save(r)" />
        <button class="sc-btn-primary h-8 px-2 text-[12px]" :disabled="busy === r.attendance_id || !tempValid(draft[r.attendance_id])" @click="save(r)">
          {{ t('common.save') }}
        </button>
      </div>
    </div>
  </section>
</template>
