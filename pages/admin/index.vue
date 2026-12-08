<script setup>
definePageMeta({ title: 'nav.dashboard' })
const { user } = useAuth()
const { t, dateLocale } = useLang()
const { data: s } = await useFetch('/api/admin/stats')
const { data: news } = await useFetch('/api/announcements')
const { data: menu } = await useFetch('/api/daily-menu')
const { data: audit } = await useFetch('/api/admin/audit', { query: { limit: 8 } })
const { data: memos } = await useFetch('/api/staff/memos', { query: { status: 'NEW' } })
const money = (n) => 'RM ' + Number(n || 0).toLocaleString(dateLocale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const menuIcon = { BREAKFAST: '☀', MORNING_SNACK: '🍌', LUNCH: '🍚', AFTERNOON_SNACK: '🍪', DINNER: '🌙' }
const menuSlotKey = { BREAKFAST: 'breakfast', MORNING_SNACK: 'morningSnack', LUNCH: 'lunch', AFTERNOON_SNACK: 'afternoonSnack', DINNER: 'dinner' }
const menuByBranch = computed(() => groupByBranch(menu.value))
const h = computed(() => s.value?.headline || {})
// Only one parents can see right now — not one that has ended or has not started yet.
const banner = computed(() => (news.value || []).find(a => a.is_banner && a.status === 'PUBLISHED' && !a.expired && !a.scheduled))
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-xl font-semibold">{{ t('dashboard.centreOverview') }}</h1>
      <p class="text-[13px] text-sc-n700">{{ t('common.signedInAs') }} {{ user?.full_name }}</p>
      <p class="sc-hint">{{ new Date().toLocaleDateString(dateLocale, { weekday:'long', day:'numeric', month:'long', year:'numeric', timeZone:'Asia/Kuala_Lumpur' }) }}</p>
    </div>

    <div v-if="banner" class="sc-card p-4 flex items-start gap-3"
         :class="banner.tone==='CELEBRATION' ? 'bg-sc-honey-100 border-sc-honey' : banner.tone==='IMPORTANT' ? 'bg-sc-orange-50 border-sc-orange' : 'bg-[#E7F1F4] border-sc-info'">
      <span class="text-xl">{{ banner.tone === 'CELEBRATION' ? '🎉' : banner.tone === 'IMPORTANT' ? '❗' : 'ℹ' }}</span>
      <div class="min-w-0">
        <div class="font-semibold text-sc-n900">{{ banner.title }}</div>
        <p class="text-[13px] text-sc-n700 mt-0.5">{{ banner.body }}</p>
      </div>
      <NuxtLink to="/admin/announcements" class="sc-btn-secondary h-8 ml-auto shrink-0">{{ t('nav.newsletter') }}</NuxtLink>
    </div>

    <!-- things that need a person -->
    <div v-if="h.fever || h.needTemp || h.newMemos || h.pendingPayments" class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <NuxtLink v-if="h.fever" to="/staff/attendance" class="sc-card p-3 border-sc-danger-700 bg-[#FCEAE7]">
        <div class="sc-chip-danger mb-1">⚠ {{ t('dash.feverToday') }}</div>
        <div class="text-[13px] text-sc-danger-700">{{ t('dash.feverCount', { n: h.fever }) }}</div>
      </NuxtLink>
      <NuxtLink v-if="h.needTemp" to="/kiosk" class="sc-card p-3 border-sc-warning-700 bg-sc-honey-100">
        <div class="sc-chip-warning mb-1">{{ t('dash.tempMissing') }}</div>
        <div class="text-[13px] text-sc-warning-700">{{ t('dash.checkinsIncomplete', { n: h.needTemp }) }}</div>
      </NuxtLink>
      <NuxtLink v-if="h.newMemos" to="/staff/memos" class="sc-card p-3 border-sc-info">
        <div class="sc-chip-info mb-1">{{ t('nav.parentNotes') }}</div>
        <div class="text-[13px] text-sc-info-700">{{ t('dash.notesUnacked', { n: h.newMemos }) }}</div>
      </NuxtLink>
      <NuxtLink v-if="h.pendingPayments" to="/admin/payments" class="sc-card p-3 border-sc-warning-700">
        <div class="sc-chip-warning mb-1">{{ t('nav.payments') }}</div>
        <div class="text-[13px] text-sc-warning-700">{{ t('dash.paymentsWaiting', { n: h.pendingPayments }) }}</div>
      </NuxtLink>
    </div>

    <!-- headline numbers -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div class="sc-card p-4">
        <div class="text-[13px] text-sc-n500">{{ t('dashboard.childrenEnrolled') }}</div>
        <div class="text-3xl font-semibold mt-1">{{ h.children }}</div>
        <div class="text-[12px] text-sc-n500 mt-1">{{ t('dash.nClassrooms', { n: h.classrooms }) }}</div>
      </div>
      <div class="sc-card p-4">
        <div class="text-[13px] text-sc-n500">{{ t('dashboard.inToday') }}</div>
        <div class="text-3xl font-semibold mt-1 text-sc-success-700">{{ h.present }}</div>
        <div class="text-[12px] text-sc-n500 mt-1">{{ t('dash.todayBreakdown', { out: h.out, absent: h.absent, notIn: h.notArrived }) }}</div>
      </div>
      <div class="sc-card p-4">
        <div class="text-[13px] text-sc-n500">{{ t('dashboard.people') }}</div>
        <div class="text-3xl font-semibold mt-1">{{ h.staff }}</div>
        <div class="text-[12px] text-sc-n500 mt-1">{{ t('dash.staffParents', { n: h.parents }) }}</div>
      </div>
      <div v-if="s?.finance" class="sc-card p-4">
        <div class="text-[13px] text-sc-n500">{{ t('dashboard.outstandingFees') }}</div>
        <div class="text-3xl font-semibold mt-1 tnum" :class="s.finance.outstanding > 0 ? 'text-sc-warning-700' : ''">{{ money(s.finance.outstanding) }}</div>
        <div class="text-[12px] text-sc-n500 mt-1">{{ t('dash.collectedOf', { collected: money(s.finance.collected), billed: money(s.finance.billed) }) }}</div>
      </div>
    </div>

    <section v-if="menu?.length" class="sc-card p-4">
      <div class="flex items-center justify-between mb-3">
        <h2 class="font-semibold">{{ t('dailyMenu.todayMenu') }}</h2>
        <NuxtLink to="/admin/daily-menu" class="text-[13px] text-sc-orange-700">{{ t('common.edit') }}</NuxtLink>
      </div>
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
      <section class="sc-card p-4 lg:col-span-2">
        <div class="flex items-center justify-between mb-3">
          <h2 class="font-semibold">{{ t('dashboard.attendance14') }}</h2>
          <NuxtLink to="/staff/attendance" class="text-[13px] text-sc-orange-700">{{ t('nav.attendance') }}</NuxtLink>
        </div>
        <Sparkbars :data="s?.trend || []" :height="80" />
        <div class="flex justify-between text-[11px] text-sc-n500 mt-1">
          <span>{{ s?.trend?.[0] ? new Date(s.trend[0].date).toLocaleDateString(dateLocale,{day:'2-digit',month:'short', timeZone:'Asia/Kuala_Lumpur' }) : '' }}</span>
          <span>{{ t('common.today').toLowerCase() }}</span>
        </div>
      </section>

      <section class="sc-card p-4">
        <h2 class="font-semibold mb-3">{{ t('dashboard.ageSpread') }}</h2>
        <div class="space-y-2">
          <div v-for="b in s?.ageBands" :key="b.band" class="flex items-center gap-2">
            <span class="w-10 text-[12px] text-sc-n500 tnum">{{ b.band }}y</span>
            <div class="flex-1 h-4 bg-sc-n100 rounded-sm overflow-hidden">
              <div class="h-full bg-sc-orange" :style="{ width: (h.children ? (b.count / h.children * 100) : 0) + '%' }" />
            </div>
            <span class="w-6 text-right tnum text-[13px]">{{ b.count }}</span>
          </div>
        </div>
      </section>
    </div>

    <div class="grid lg:grid-cols-2 gap-6">
      <section class="sc-card">
        <header class="px-4 py-3 border-b border-sc-n200 flex items-center justify-between">
          <h2 class="font-semibold">{{ t('dashboard.classroomOccupancy') }}</h2>
          <NuxtLink to="/admin/classes" class="text-[13px] text-sc-orange-700">{{ t('common.view') }}</NuxtLink>
        </header>
        <div class="overflow-x-auto"><table class="sc-table">
          <thead><tr><th>{{ t('common.classroom') }}</th><th>{{ t('children.program') }}</th><th class="w-40"></th><th class="text-right">{{ t('classes.enrolled') }}</th></tr></thead>
          <tbody>
            <tr v-for="r in s?.classrooms" :key="r.id">
              <td class="font-medium text-sc-n900">{{ r.name }}</td>
              <td class="text-[12px] text-sc-n500">{{ r.program }}</td>
              <td>
                <div class="h-2 bg-sc-n100 rounded-full overflow-hidden">
                  <div class="h-full rounded-full" :class="r.fill >= 100 ? 'bg-sc-danger-700' : r.fill >= 80 ? 'bg-sc-honey' : 'bg-sc-success'"
                       :style="{ width: Math.min(100, r.fill) + '%' }" />
                </div>
              </td>
              <td class="text-right tnum">{{ r.enrolled }}/{{ r.capacity }}</td>
            </tr>
          </tbody>
        </table></div>
      </section>

      <section class="sc-card">
        <header class="px-4 py-3 border-b border-sc-n200 flex items-center justify-between">
          <h2 class="font-semibold">{{ t('dashboard.notesNeedingAttention') }}</h2>
          <NuxtLink to="/staff/memos" class="text-[13px] text-sc-orange-700">{{ t('common.all') }}</NuxtLink>
        </header>
        <ul class="divide-y divide-sc-n200 max-h-64 overflow-y-auto">
          <li v-for="m in memos?.slice(0,6)" :key="m.id" class="px-4 py-2.5">
            <div class="flex items-center gap-2 mb-0.5">
              <span :class="m.type==='EARLY_PICKUP' ? 'sc-chip-danger' : 'sc-chip-info'">{{ m.type.replace('_',' ').toLowerCase() }}</span>
              <span class="text-[13px] font-medium text-sc-n900">{{ m.nickname }}</span>
              <span class="text-[12px] text-sc-n500">{{ m.classroom }}</span>
              <span v-if="m.pickup_time" class="sc-chip-warning ml-auto tnum">{{ m.pickup_time }}</span>
            </div>
            <p class="text-[13px] text-sc-n700 line-clamp-2">{{ m.body }}</p>
          </li>
          <li v-if="!memos?.length" class="px-4 py-8 text-center text-sc-n500 text-[13px]">{{ t('dashboard.nothingOutstanding') }}</li>
        </ul>
      </section>
    </div>

    <section class="sc-card">
      <header class="px-4 py-3 border-b border-sc-n200 flex items-center justify-between">
        <h2 class="font-semibold">{{ t('dashboard.recentActivity') }}</h2>
        <NuxtLink to="/admin/audit" class="text-[13px] text-sc-orange-700">{{ t('nav.auditLog') }}</NuxtLink>
      </header>
      <ul class="divide-y divide-sc-n200">
        <li v-for="a in audit?.rows" :key="a.id" class="px-4 py-2.5 flex items-center gap-3">
          <span :class="{ 'sc-chip-danger': a.severity==='CRITICAL', 'sc-chip-warning': a.severity==='WARNING',
                          'sc-chip-neutral': a.severity==='NOTICE', 'sc-chip-info': a.severity==='INFO' }">{{ a.severity.toLowerCase() }}</span>
          <span class="text-[13px] text-sc-n900">{{ t('auditAction.' + a.action) === a.action ? a.action.replaceAll('_', ' ').toLowerCase() : t('auditAction.' + a.action) }}</span>
          <span class="text-[12px] text-sc-n500 truncate">{{ a.entity_label || a.entity }}</span>
          <span class="text-[12px] text-sc-n500 ml-auto shrink-0">{{ a.actor_name }} · {{ new Date(a.created_at).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
