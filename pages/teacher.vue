<script setup>
definePageMeta({ title: 'nav.myClasses' })
const { data: d, refresh } = await useFetch('/api/staff/my-dashboard')
const { user } = useAuth()
const { t, dateLocale } = useLang()
const { data: news } = await useFetch('/api/announcements')
const { data: menu } = await useFetch('/api/daily-menu')
const menuIcon = { BREAKFAST: '☀', MORNING_SNACK: '🍌', LUNCH: '🍚', AFTERNOON_SNACK: '🍪', DINNER: '🌙' }
const menuSlotKey = { BREAKFAST: 'breakfast', MORNING_SNACK: 'morningSnack', LUNCH: 'lunch', AFTERNOON_SNACK: 'afternoonSnack', DINNER: 'dinner' }
const menuByBranch = computed(() => groupByBranch(menu.value))
const c = computed(() => d.value?.counts || {})
const stateChip = { NOT_IN:'sc-chip-neutral', NEED_TEMP:'sc-chip-warning', IN:'sc-chip-success', OUT:'sc-chip-info', ABSENT:'sc-chip-neutral' }
const stateWord = computed(() => ({ NOT_IN: t('attendance.notIn'), NEED_TEMP: t('attendance.needTemp'), IN: t('attendance.in'), OUT: t('attendance.out'), ABSENT: t('attendance.absent') }))
</script>

<template>
  <div class="space-y-6">
    <div class="flex items-end gap-3 flex-wrap">
      <div>
        <h1 class="text-xl font-semibold">{{ t('dashboard.goodDay') }}, {{ user?.full_name }}</h1>
        <p class="sc-hint">
          {{ d?.classrooms?.map(r => r.name).join(' · ') || t('teacher.noClassrooms') }}
          · {{ new Date().toLocaleDateString(dateLocale, { weekday:'long', day:'numeric', month:'long', timeZone:'Asia/Kuala_Lumpur' }) }}
        </p>
      </div>
      <div class="ml-auto flex gap-2">
        <NuxtLink to="/staff/activities?new=1" class="sc-btn-primary">✎ {{ t('dashboard.recordActivity') }}</NuxtLink>
      </div>
    </div>

    <div v-if="!d?.classrooms?.length" class="sc-card p-8 text-center">
      <p class="text-sc-n500">{{ t('teacher.notAssigned') }}</p>
    </div>

    <template v-else>
      <div v-if="c.fever" class="sc-card p-4 border-sc-danger-700 bg-[#FCEAE7] flex items-center gap-3">
        <span class="sc-chip-danger">⚠ {{ t('teacher.fever') }}</span>
        <span class="text-sc-danger-700 font-medium">{{ t('teacher.feverToday', { n: c.fever }) }}</span>
        <NuxtLink to="/staff/attendance" class="sc-btn-secondary h-8 ml-auto">{{ t('teacher.review') }}</NuxtLink>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">{{ t('dashboard.myChildren') }}</div><div class="text-2xl font-semibold mt-1">{{ c.total }}</div></div>
        <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">{{ t('cp.in') }}</div><div class="text-2xl font-semibold mt-1 text-sc-success-700">{{ c.in }}</div></div>
        <NuxtLink to="/kiosk" class="sc-card p-4 hover:border-sc-orange"><div class="text-[13px] text-sc-n500">{{ t('attendance.needTemp') }}</div><div class="text-2xl font-semibold mt-1 text-sc-warning-700">{{ c.needTemp }}</div></NuxtLink>
        <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">{{ t('teacher.notArrived') }}</div><div class="text-2xl font-semibold mt-1">{{ c.notIn }}</div></div>
        <div class="sc-card p-4"><div class="text-[13px] text-sc-n500">{{ t('teacher.goneHome') }}</div><div class="text-2xl font-semibold mt-1 text-sc-info-700">{{ c.out }}</div></div>
      </div>

      <section v-if="menu?.length" class="sc-card p-4">
        <h2 class="font-semibold mb-3">{{ t('dailyMenu.todayMenu') }}</h2>
        <div class="space-y-3">
          <div v-for="g in menuByBranch" :key="g.id">
            <div v-if="menuByBranch.length > 1" class="text-[12px] font-semibold text-sc-n700 mb-1.5">{{ g.name }}</div>
            <div class="flex gap-4 flex-wrap">
              <div v-for="m in g.items" :key="m.id" class="flex items-start gap-2">
                <span class="text-lg">{{ menuIcon[m.meal_slot] }}</span>
                <div>
                  <div class="text-[12px] font-medium text-sc-n500">{{ t('dailyMenu.' + menuSlotKey[m.meal_slot]) }}</div>
                  <div class="text-[13px] text-sc-n900">{{ m.description }}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div class="grid lg:grid-cols-3 gap-6">
        <section class="sc-card lg:col-span-2">
          <header class="px-4 py-3 border-b border-sc-n200 flex items-center justify-between">
            <h2 class="font-semibold">{{ t('dashboard.myChildren') }}</h2>
            <NuxtLink to="/kiosk" class="text-[13px] text-sc-orange-700">{{ t('teacher.checkInOut') }}</NuxtLink>
          </header>
          <div class="p-3 grid gap-2" style="grid-template-columns: repeat(auto-fill, minmax(160px,1fr))">
            <div v-for="k in d.children" :key="k.id" class="border border-sc-n200 rounded-md p-2.5">
              <div class="flex items-center gap-2 mb-1.5">
                <ChildAvatar :name="k.nickname" :file-id="k.photo_file_id" :size="36" />
                <div class="min-w-0">
                  <div class="text-[13px] font-medium text-sc-n900 truncate">{{ k.nickname }}</div>
                  <div class="text-[11px] text-sc-n500 truncate">{{ k.classroom }}</div>
                </div>
              </div>
              <div class="flex flex-wrap gap-1">
                <span :class="stateChip[k.state]">{{ stateWord[k.state] }}</span>
                <span v-if="k.temperature" :class="k.is_fever ? 'sc-chip-danger' : 'sc-chip-neutral'">{{ k.temperature }}°</span>
                <span v-if="k.allergies" class="sc-chip-danger">⚠</span>
              </div>
            </div>
          </div>
        </section>

        <div class="space-y-6">
          <section class="sc-card">
            <header class="px-4 py-3 border-b border-sc-n200 flex items-center justify-between">
              <h2 class="font-semibold">{{ t('nav.parentNotes') }}</h2>
              <NuxtLink to="/staff/memos" class="text-[13px] text-sc-orange-700">{{ t('common.all') }}</NuxtLink>
            </header>
            <ul class="divide-y divide-sc-n200">
              <li v-for="m in d.memos" :key="m.id" class="px-4 py-2.5">
                <div class="flex items-center gap-2 mb-0.5">
                  <span :class="m.type==='EARLY_PICKUP' ? 'sc-chip-danger' : 'sc-chip-info'">{{ m.type.replace('_',' ').toLowerCase() }}</span>
                  <span class="text-[13px] font-medium">{{ m.child }}</span>
                  <span v-if="m.pickup_time" class="sc-chip-warning ml-auto tnum">{{ m.pickup_time }}</span>
                </div>
                <p class="text-[13px] text-sc-n700">{{ m.body }}</p>
                <p class="text-[11px] text-sc-n500 mt-0.5">{{ m.parent }}</p>
              </li>
              <li v-if="!d.memos.length" class="px-4 py-6 text-center text-sc-n500 text-[13px]">{{ t('teacher.noNotes') }}</li>
            </ul>
          </section>

          <section class="sc-card">
            <header class="px-4 py-3 border-b border-sc-n200 flex items-center justify-between">
              <h2 class="font-semibold">{{ t('dashboard.todayActivities') }}</h2>
              <NuxtLink to="/staff/activities" class="text-[13px] text-sc-orange-700">{{ t('common.all') }}</NuxtLink>
            </header>
            <ul class="divide-y divide-sc-n200">
              <li v-for="a in d.todayActivities" :key="a.id" class="px-4 py-2.5">
                <div class="text-[13px] font-medium text-sc-n900">{{ a.title }}</div>
                <div class="text-[12px] text-sc-n500">{{ a.where }} · {{ t('teacher.nChildren', { n: a.participants }) }}</div>
              </li>
              <li v-if="!d.todayActivities.length" class="px-4 py-6 text-center">
                <p class="text-sc-n500 text-[13px] mb-2">{{ t('teacher.nothingToday') }}</p>
                <NuxtLink to="/staff/activities?new=1" class="sc-btn-primary h-9">{{ t('teacher.recordActivity') }}</NuxtLink>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </template>
  </div>
</template>
