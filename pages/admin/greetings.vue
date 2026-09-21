<script setup>
definePageMeta({ title: 'Greetings' })
const { data: rows, refresh } = await useFetch('/api/admin/greetings')
const show = ref(false); const busy = ref(false); const err = ref('')
const f = reactive({ text: '', category: 'GENERAL' })
const categories = [['GENERAL', 'Anytime'], ['MORNING', 'Morning'], ['AFTERNOON', 'Afternoon'], ['EVENING', 'Evening']]

async function add() {
  err.value = ''; busy.value = true
  try {
    await $fetch('/api/admin/greetings', { method: 'POST', body: { ...f } })
    f.text = ''; show.value = false
    await refresh()
  } catch (e) { err.value = e?.data?.message || 'Could not save.' }
  finally { busy.value = false }
}
async function toggle(g) { await $fetch('/api/admin/greetings/toggle', { method: 'POST', body: { id: g.id, active: !g.active } }); await refresh() }
async function remove(g) {
  if (!confirm('Remove this message?')) return
  await $fetch('/api/admin/greetings/delete', { method: 'POST', body: { id: g.id } }); await refresh()
}
const catLabel = Object.fromEntries(categories)
</script>

<template>
  <div class="space-y-4 max-w-3xl">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-semibold">Greetings</h1>
      <span class="sc-chip-neutral">{{ rows?.length || 0 }}</span>
      <button class="sc-btn-primary ml-auto" @click="show = !show">{{ show ? 'Close' : '+ Add a message' }}</button>
    </div>
    <p class="sc-hint">
      Shown on the kiosk screen when a child or staff member taps in — one is picked at random each time,
      matching the time of day. Use <code>{name}</code> for their name and <code>{temp}</code> for the reading, e.g.
      "Hi {name}! Temperature is {temp}°C. Hope you have a good day."
    </p>

    <p v-if="err" class="sc-card border-sc-danger-700 bg-[#FCEAE7] text-sc-danger-700 p-3">⚠ {{ err }}</p>

    <section v-if="show" class="sc-card p-4 space-y-3">
      <div>
        <label class="sc-label" for="gt">Message</label>
        <input id="gt" v-model="f.text" class="sc-input" placeholder="Hi {name}! You look great today." />
      </div>
      <div>
        <span class="sc-label">When</span>
        <div class="flex gap-2">
          <button v-for="c in categories" :key="c[0]" type="button"
                  class="px-3 py-1.5 rounded-full text-[13px] border"
                  :class="f.category===c[0] ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-medium' : 'border-sc-n300'"
                  @click="f.category = c[0]">{{ c[1] }}</button>
        </div>
      </div>
      <button class="sc-btn-primary" :disabled="busy || !f.text.trim()" @click="add">Save</button>
    </section>

    <div class="space-y-2">
      <div v-for="g in rows" :key="g.id" class="sc-card p-3 flex items-center gap-3" :class="!g.active && 'opacity-50'">
        <span class="sc-chip-honey shrink-0">{{ catLabel[g.category] }}</span>
        <span class="text-[14px] text-sc-n900 flex-1">{{ g.text }}</span>
        <button class="sc-btn-ghost h-8" @click="toggle(g)">{{ g.active ? 'Disable' : 'Enable' }}</button>
        <button class="sc-btn-ghost h-8 text-sc-danger-700" @click="remove(g)">Delete</button>
      </div>
      <div v-if="!rows?.length" class="sc-card p-10 text-center text-sc-n500">No messages yet.</div>
    </div>
  </div>
</template>
