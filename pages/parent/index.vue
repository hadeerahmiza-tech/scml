<script setup>
definePageMeta({ layout: 'family' })
const { data: d, refresh } = await useFetch('/api/parent/dashboard')
const { data: news } = await useFetch('/api/announcements')
const { data: care } = await useFetch('/api/parent/care')
const { data: menu } = await useFetch('/api/daily-menu')
const menuIcon = { BREAKFAST: '☀', MORNING_SNACK: '🍌', LUNCH: '🍚', AFTERNOON_SNACK: '🍪', DINNER: '🌙' }
const menuSlotKey = { BREAKFAST: 'breakfast', MORNING_SNACK: 'morningSnack', LUNCH: 'lunch', AFTERNOON_SNACK: 'afternoonSnack', DINNER: 'dinner' }
const careFor = (id) => (care.value || []).filter(c => c.child_id === id)
const careIcon = { MEAL:'🍽', NAP:'☾', NAPPY:'◻', TOILET:'◇', MILK:'◉', DRINK:'○', BATH:'≋', MEDICATION:'✚' }
const { user } = useAuth()
const { t, dateLocale, locale } = useLang()
// PERMATA areas carry both names; the chosen language leads.
const areaName = (en, bm) => (locale.value === 'ms' ? bm || en : en)
const areaOther = (en, bm) => (locale.value === 'ms' ? en : bm)

const kids = computed(() => d.value?.children || [])
// Eldest first (the server orders them). The chosen child's branch sets the colours and
// logo, and the choice carries to the other parent screens.
const { childId } = useBrand()
const active = ref(Math.max(0, kids.value.findIndex((k) => k.id === childId.value)))
watchEffect(() => { childId.value = kids.value[active.value]?.id ?? null })
const banner = computed(() => (news.value || []).find(a => a.is_banner && a.status !== 'PENDING' && a.status !== 'REJECTED'))

const stateWord = computed(() => ({ NOT_IN: t('parent.notArrivedYet'), NEED_TEMP: t('attendance.in'), IN: t('parent.atCentre'), OUT: t('parent.goneHome'), ABSENT: t('attendance.absent') }))
const stateChip = { NOT_IN: 'sc-chip-neutral', NEED_TEMP: 'sc-chip-warning', IN: 'sc-chip-success', OUT: 'sc-chip-info', ABSENT: 'sc-chip-neutral' }
const levelChip = { ACHIEVED: 'sc-chip-success', DEVELOPING: 'sc-chip-warning', EMERGING: 'sc-chip-neutral' }
const hm = (x) => x ? new Date(x).toLocaleTimeString(dateLocale.value, { hour: '2-digit', minute: '2-digit', timeZone:'Asia/Kuala_Lumpur' }) : null
const money = (n) => 'RM ' + Number(n || 0).toFixed(2)
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="font-brand text-2xl text-sc-ink">{{ t('dashboard.hello') }}, {{ user?.full_name }}</h1>
      <p class="sc-hint">{{ new Date().toLocaleDateString(dateLocale, { weekday:'long', day:'numeric', month:'long', timeZone:'Asia/Kuala_Lumpur' }) }}</p>
    </div>

    <div v-if="banner" class="sc-card p-4 bg-sc-honey-100 border-sc-honey" style="border-radius:12px">
      <div class="flex items-start gap-2">
        <span class="text-xl">{{ banner.tone === 'CELEBRATION' ? '🎉' : 'ℹ' }}</span>
        <div>
          <div class="font-semibold text-sc-ink">{{ banner.title }}</div>
          <p class="text-[13px] text-sc-n700 mt-0.5">{{ banner.body }}</p>
        </div>
      </div>
    </div>

    <!-- one tab per child; a parent with three children sees all three -->
    <div v-if="kids.length > 1" class="flex gap-2 overflow-x-auto pb-1">
      <button v-for="(k, i) in kids" :key="k.id"
        class="flex items-center gap-2 px-3 py-2 rounded-full border whitespace-nowrap transition-colors"
        :class="active === i ? 'bg-sc-orange-50 border-sc-orange text-sc-orange-700 font-semibold' : 'bg-white border-sc-n200 text-sc-n700'"
        @click="active = i">
        <ChildAvatar :name="k.nickname" :file-id="k.photo_file_id" :size="28" />
        {{ k.nickname }}
      </button>
    </div>

    <div v-if="!kids.length" class="sc-card p-8 text-center space-y-3" style="border-radius:12px">
      <p class="text-sc-n500">{{ t('parent.noChildren') }}</p>
      <NuxtLink to="/parent/register-child" class="sc-btn-primary">{{ t('reg.title') }}</NuxtLink>
      <p class="sc-hint">{{ t('ph.alreadyRegistered') }}</p>
    </div>

    <section v-if="menu?.length" class="sc-card p-4" style="border-radius:12px">
      <h2 class="font-brand text-lg text-sc-ink mb-3">{{ t('dailyMenu.todayMenu') }}</h2>
      <ul class="space-y-2">
        <li v-for="m in menu" :key="m.id" class="flex items-start gap-3">
          <span class="text-lg leading-none mt-0.5">{{ menuIcon[m.meal_slot] }}</span>
          <div class="min-w-0">
            <div class="text-[12px] font-medium text-sc-n500">{{ t('dailyMenu.' + menuSlotKey[m.meal_slot]) }}</div>
            <div class="text-[14px] text-sc-n900">{{ m.description }}</div>
          </div>
        </li>
      </ul>
    </section>

    <template v-for="(k, i) in kids" :key="k.id">
      <div v-show="active === i || kids.length === 1" class="space-y-4">
        <!-- today -->
        <section class="sc-card p-4" style="border-radius:12px">
          <div class="flex items-center gap-3 mb-3">
            <ChildAvatar :name="k.nickname" :file-id="k.photo_file_id" :size="48" />
            <div>
              <h2 class="font-brand text-xl text-sc-ink">{{ k.nickname }}</h2>
              <p class="sc-hint">{{ k.classroom }} · {{ k.program ? t('program.' + k.program) : '' }}</p>
              <p class="text-[12px] text-sc-n500 tnum">{{ t('student.id') }} {{ k.student_id }}</p>
            </div>
            <span :class="stateChip[k.today.state]" class="ml-auto">{{ stateWord[k.today.state] }}</span>
          </div>

          <div v-if="k.today.is_fever" class="sc-chip-danger w-full justify-start mb-2">
            ⚠ Fever recorded today: {{ k.today.temperature }} °C — the centre will have contacted you.
          </div>
          <p v-if="k.allergies" class="sc-chip-danger w-full justify-start mb-2">⚠ {{ t('parent.allergyOnFile') }}: {{ k.allergies }}</p>

          <div class="grid grid-cols-3 gap-2 text-center">
            <div class="bg-sc-n50 rounded-lg p-2.5">
              <div class="text-[11px] text-sc-n500">{{ t('attendance.arrived') }}</div>
              <div class="font-semibold tnum">{{ hm(k.today.check_in_at) || '—' }}</div>
            </div>
            <div class="bg-sc-n50 rounded-lg p-2.5">
              <div class="text-[11px] text-sc-n500">{{ t('attendance.temperature') }}</div>
              <div class="font-semibold tnum" :class="k.today.is_fever && 'text-sc-danger-700'">{{ k.today.temperature ? k.today.temperature + '°' : '—' }}</div>
            </div>
            <div class="bg-sc-n50 rounded-lg p-2.5">
              <div class="text-[11px] text-sc-n500">{{ t('attendance.home') }}</div>
              <div class="font-semibold tnum">{{ hm(k.today.check_out_at) || '—' }}</div>
            </div>
          </div>

          <NuxtLink :to="`/parent/notes?child=${k.id}`" class="sc-btn-secondary w-full mt-3">✉ {{ t('parent.sendNote') }} {{ k.nickname }}</NuxtLink>
        </section>

        <!-- care log -->
        <section v-if="careFor(k.id).length" class="sc-card p-4" style="border-radius:12px">
          <h2 class="font-brand text-lg text-sc-ink mb-3">{{ t('parent.childDay', { name: k.nickname }) }}</h2>
          <ul class="space-y-2">
            <li v-for="c in careFor(k.id).slice(0,12)" :key="c.id" class="flex items-start gap-3">
              <span class="text-lg leading-none mt-0.5">{{ careIcon[c.type] }}</span>
              <div class="min-w-0">
                <div class="text-[14px] text-sc-n900">
                  {{ c.meal_slot ? t('mealSlot.' + c.meal_slot) : t('careType.' + c.type) }}
                  <span v-if="c.intake" class="text-sc-n700">— {{ t('intake.' + c.intake) }}</span>
                </div>
                <div v-if="c.detail" class="text-[13px] text-sc-n700">{{ c.detail }}</div>
              </div>
              <time class="ml-auto text-[12px] text-sc-n500 tnum shrink-0">{{ hm(c.at) }}</time>
            </li>
          </ul>
        </section>

        <!-- progress -->
        <section class="sc-card p-4" style="border-radius:12px">
          <h2 class="font-brand text-lg text-sc-ink mb-1">{{ t('parent.childProgress', { name: k.nickname }) }}</h2>
          <p class="sc-hint mb-3">{{ t('ph.permataWhere', { name: k.nickname }) }}</p>
          <div v-if="k.progressSummary.length" class="space-y-2">
            <div v-for="p in k.progressSummary" :key="p.code" class="flex items-center gap-3">
              <div class="w-40 shrink-0">
                <div class="text-[13px] font-medium text-sc-n900">{{ areaName(p.domain, p.bm) }}</div>
                <div class="text-[11px] text-sc-n500">{{ areaOther(p.domain, p.bm) }}</div>
              </div>
              <div class="flex-1 h-2.5 bg-sc-n100 rounded-full overflow-hidden">
                <div class="h-full rounded-full transition-all"
                     :class="p.score===3 ? 'bg-sc-success' : p.score===2 ? 'bg-sc-honey' : 'bg-sc-n300'"
                     :style="{ width: (p.score/3*100) + '%' }" />
              </div>
              <span :class="levelChip[p.level]" class="w-24 justify-center shrink-0">{{ t('progress.' + p.level.toLowerCase()) }}</span>
            </div>
          </div>
          <p v-else class="text-sc-n500 text-[13px]">{{ t('ph.noObservations') }}</p>

          <details v-if="k.progress.length" class="mt-3">
            <summary class="text-[13px] text-sc-orange-700 cursor-pointer">{{ t('ph.teacherNotes', { n: k.progress.length }) }}</summary>
            <ul class="mt-2 space-y-2">
              <li v-for="(o, j) in k.progress" :key="j" class="border-l-2 border-sc-orange pl-3">
                <div class="text-[13px]"><strong>{{ areaName(o.domain, o.bm) }}</strong> — <span class="text-sc-n500">{{ t('progress.' + o.level.toLowerCase()) }}</span></div>
                <p v-if="o.note" class="text-[13px] text-sc-n700">{{ o.note }}</p>
                <div v-if="o.photos?.length" class="flex gap-2 mt-1.5 flex-wrap">
                  <a v-for="f in o.photos" :key="f" :href="`/api/files/${f}`" target="_blank" rel="noopener">
                    <img :src="`/api/files/${f}?thumb=1`" alt="" class="w-16 h-16 rounded-md object-cover border border-sc-n200" loading="lazy" />
                  </a>
                </div>
                <div class="text-[11px] text-sc-n500">{{ new Date(o.observed_on).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</div>
              </li>
            </ul>
          </details>
        </section>

        <!-- activities -->
        <section class="sc-card p-4" style="border-radius:12px">
          <h2 class="font-brand text-lg text-sc-ink mb-3">{{ t('parent.whatDoing', { name: k.nickname }) }}</h2>
          <ul v-if="k.activities.length" class="space-y-3">
            <li v-for="a in k.activities" :key="a.id" class="border-l-2 border-sc-orange pl-3">
              <div class="flex items-center gap-2 flex-wrap">
                <strong class="text-sc-n900 text-[14px]">{{ a.title }}</strong>
                <span v-if="a.scope==='INDIVIDUAL'" class="sc-chip-info">{{ t('ph.justChild', { name: k.nickname }) }}</span>
              </div>
              <p v-if="a.description" class="text-[13px] text-sc-n700 mt-0.5">{{ a.description }}</p>
              <p v-if="a.note" class="text-[13px] text-sc-warning-700 bg-sc-honey-100 rounded-md px-2 py-1 mt-1">
                About {{ k.nickname }}: {{ a.note }}
              </p>
              <div class="flex flex-wrap gap-1 mt-1">
                <span v-for="dm in a.domains" :key="dm" class="sc-chip-neutral">{{ dm }}</span>
              </div>
              <div class="text-[11px] text-sc-n500 mt-1">{{ new Date(a.date).toLocaleDateString(dateLocale, { weekday:'short', day:'numeric', month:'short', timeZone:'Asia/Kuala_Lumpur' }) }} · {{ a.classroom }}</div>
            </li>
          </ul>
          <p v-else class="text-sc-n500 text-[13px]">{{ t('ph.nothingThisWeek') }}</p>
        </section>
      </div>
    </template>

    <NuxtLink to="/parent/register-child" class="sc-card p-4 flex items-center gap-3 hover:border-sc-orange" style="border-radius:12px">
      <span class="text-xl">⊕</span>
      <div>
        <div class="font-semibold text-sc-ink">{{ t('parent.registerAnother') }}</div>
        <div class="sc-hint">{{ t('parent.registerSub') }}</div>
      </div>
    </NuxtLink>

    <!-- fees across all children -->
    <section v-if="d?.invoices?.length" class="sc-card p-4" style="border-radius:12px">
      <div class="flex items-center justify-between mb-2">
        <h2 class="font-brand text-lg text-sc-ink">{{ t('parent.feesDue') }}</h2>
        <NuxtLink to="/parent/payments" class="text-[13px] text-sc-orange-700">{{ t('parent.payInform') }}</NuxtLink>
      </div>
      <ul class="divide-y divide-sc-n200">
        <li v-for="i in d.invoices" :key="i.id" class="py-2 flex items-center gap-2">
          <div>
            <div class="text-[13px] font-medium text-sc-n900">{{ i.child }}</div>
            <div class="text-[12px] text-sc-n500">{{ i.invoice_no }} · {{ t('fees.due') }} {{ new Date(i.due_on).toLocaleDateString(dateLocale, { timeZone:'Asia/Kuala_Lumpur' }) }}</div>
          </div>
          <div class="ml-auto text-right">
            <div class="font-semibold tnum">{{ money(i.total - i.paid) }}</div>
            <span :class="i.status==='OVERDUE' ? 'sc-chip-danger' : 'sc-chip-warning'">{{ t('invStatus.' + i.status) }}</span>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>
