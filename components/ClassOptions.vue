<script setup>
/**
 * The <option>s of a classroom picker, placed inside the page's own <select>.
 *
 * Someone who covers one branch sees that branch's rooms, plainly. Someone who covers
 * several — a super admin, a relief teacher — sees them grouped under each branch, so two
 * rooms with the same name are never mistaken for one another.
 *
 * `centreIds` narrows the list to the branches in question (a parent's, a fee plan's,
 * a newsletter's); left empty, every room given is offered.
 */
const props = defineProps({
  rooms: { type: Array, default: () => [] },
  centreIds: { type: Array, default: () => [] },
  count: { type: Boolean, default: false },
})
const shown = computed(() => {
  const ids = props.centreIds.map(Number).filter(Boolean)
  return (props.rooms || []).filter((r) => !ids.length || ids.includes(Number(r.centre_id)))
})
const groups = computed(() => {
  const by = new Map()
  for (const r of shown.value) {
    if (!by.has(r.centre_id)) by.set(r.centre_id, { id: r.centre_id, name: r.branch, rooms: [] })
    by.get(r.centre_id).rooms.push(r)
  }
  return [...by.values()].sort((a, b) => String(a.name).localeCompare(String(b.name)))
})
const label = (r) => (props.count ? `${r.name} (${r.enrolled})` : r.name)
</script>

<template>
  <template v-if="groups.length > 1">
    <optgroup v-for="g in groups" :key="g.id" :label="g.name">
      <option v-for="r in g.rooms" :key="r.id" :value="r.id">{{ label(r) }}</option>
    </optgroup>
  </template>
  <template v-else>
    <option v-for="r in shown" :key="r.id" :value="r.id">{{ label(r) }}</option>
  </template>
</template>
