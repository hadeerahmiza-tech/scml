<script setup>
/**
 * "Which branch is this for?" — the one question every create form grew when the
 * operator opened a second centre.
 *
 * Deliberately not rendered when the person covers a single branch: the server fills it
 * in for them, and a select with one option is just something else to tick.
 */
const props = defineProps({
  modelValue: { type: [Number, String], default: '' },
  centres: { type: Array, default: () => [] },
  label: { type: String, default: '' },
  id: { type: String, default: 'branch' },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useLang()
const optionLabel = (c) => (c.is_active ? c.name : `${c.name} (${t('centres.closedSuffix')})`)
</script>

<template>
  <div>
    <label class="sc-label" :for="id">{{ label || t('centres.whichBranch') }}</label>
    <select :id="id" class="sc-input" :value="modelValue"
            @change="emit('update:modelValue', $event.target.value)">
      <option value="">{{ t('centres.chooseBranch') }}</option>
      <option v-for="c in centres" :key="c.id" :value="c.id">{{ optionLabel(c) }}</option>
    </select>
  </div>
</template>
