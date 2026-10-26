<script setup>
definePageMeta({ layout: 'family' })
const { data: photos } = await useFetch('/api/parent/photos')
const open = ref(null)
const { t } = useLang()
</script>
<template>
  <div class="space-y-4">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">Photos</h1>
      <p class="sc-hint">Only photos your child appears in — ⭐ marks a close-up of just your child. {{ photos?.length || 0 }} in total.</p>
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
      <button v-for="p in photos" :key="p.id" class="relative aspect-square rounded-xl overflow-hidden bg-sc-n100" @click="open = p">
        <img :src="`/api/files/${p.file_id}?thumb=1`" :alt="p.activity" class="w-full h-full object-cover" loading="lazy" />
        <span class="absolute bottom-1 left-1 sc-chip-honey text-[10px]">{{ p.closeup ? '⭐ ' : '' }}{{ p.mine.join(', ') }}</span>
      </button>
    </div>
    <p v-if="!photos?.length" class="sc-card p-8 text-center text-sc-n500" style="border-radius:12px">
      No photos yet. Teachers add them with the day's activities.
    </p>

    <div v-if="open" class="fixed inset-0 bg-black/80 grid place-items-center p-4 z-50" @click="open = null">
      <div class="max-w-lg w-full">
        <img :src="`/api/files/${open.file_id}`" :alt="open.activity" class="w-full rounded-xl" />
        <div class="text-white mt-2 text-center">
          <div class="font-semibold">{{ open.activity }}<span v-if="open.closeup" class="ml-2 sc-chip-honey text-[11px]">⭐ {{ t('activities.closeup') }}</span></div>
          <div class="text-[13px] opacity-80">{{ open.mine.join(', ') }} · {{ new Date(open.date).toLocaleDateString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) }}</div>
        </div>
      </div>
    </div>
  </div>
</template>
