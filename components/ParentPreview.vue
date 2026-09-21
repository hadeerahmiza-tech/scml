<script setup>
const props = defineProps({ userId: Number })
const emit = defineEmits(['close'])
const { data: p, pending, refresh } = await useFetch('/api/admin/parent-detail', { query: { id: props.userId } })
const d = (x) => x ? new Date(x).toLocaleDateString('en-GB', { timeZone:'Asia/Kuala_Lumpur' }) : '—'
const money = (n) => 'RM ' + Number(n || 0).toFixed(2)
</script>

<template>
  <div class="fixed inset-0 bg-black/40 z-50 flex justify-end" @click.self="emit('close')">
    <aside class="w-full max-w-lg bg-white h-full overflow-y-auto shadow-xl">
      <header class="sticky top-0 bg-white border-b border-sc-n200 px-5 py-3 flex items-center gap-3 z-10">
        <span class="w-10 h-10 rounded-full bg-sc-orange-700 text-white grid place-items-center text-[12px] font-semibold shrink-0">
          {{ (p?.full_name || '?').split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase() }}
        </span>
        <div class="min-w-0">
          <h2 class="font-semibold text-sc-n900 truncate">{{ p?.full_name }}</h2>
          <p class="text-[12px] text-sc-n500">{{ p?.role }}</p>
        </div>
        <button class="sc-btn-secondary h-8 ml-auto" @click="emit('close')">Close</button>
      </header>

      <div v-if="pending" class="p-5 text-sc-n500">Loading…</div>
      <div v-else-if="p" class="p-5 space-y-5">
        <section>
          <h3 class="font-semibold text-sc-n900 mb-2">Contact</h3>
          <dl class="text-[13px] space-y-1">
            <div class="flex justify-between"><dt class="text-sc-n500">Email</dt><dd>{{ p.email }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">Phone</dt><dd class="tnum">{{ p.phone || '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">IC</dt><dd class="tnum">{{ p.ic_number || '—' }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">Status</dt><dd>{{ p.status.toLowerCase() }}</dd></div>
            <div class="flex justify-between"><dt class="text-sc-n500">Last signed in</dt><dd>{{ d(p.last_login_at) }}</dd></div>
          </dl>
          <p v-if="p.must_change_pw" class="sc-chip-warning mt-2">Invitation pending — has not set a password</p>
        </section>

        <section v-if="p.role !== 'PARENT'">
          <h3 class="font-semibold text-sc-n900 mb-2">Check-in card</h3>
          <p class="sc-hint mb-2">A staff member's own card — for a temperature check and greeting at the door, separate from a child's attendance.</p>
          <NfcAssign target-type="STAFF" :target-id="props.userId" :has-card="p.has_card" @changed="refresh" />
        </section>

        <section v-if="p.children.length">
          <h3 class="font-semibold text-sc-n900 mb-2">Their children</h3>
          <ul class="space-y-2">
            <li v-for="k in p.children" :key="k.id" class="border border-sc-n200 rounded-md p-2.5">
              <div class="flex items-center gap-2 flex-wrap">
                <strong class="text-sc-n900">{{ k.name }}</strong>
                <span class="sc-chip-honey">{{ k.classroom || 'not placed' }}</span>
                <span class="sc-chip-neutral">{{ k.relationship.toLowerCase() }}</span>
                <span v-if="k.is_billing" class="sc-chip-info">billed</span>
                <span v-if="k.status==='PENDING'" class="sc-chip-warning">awaiting placement</span>
              </div>
              <div v-if="k.allergies" class="sc-chip-danger mt-1">⚠ {{ k.allergies }}</div>
            </li>
          </ul>
        </section>

        <section v-if="p.classrooms.length">
          <h3 class="font-semibold text-sc-n900 mb-2">Classrooms taught</h3>
          <div class="flex flex-wrap gap-2"><span v-for="c in p.classrooms" :key="c" class="sc-chip-honey">{{ c }}</span></div>
        </section>

        <section v-if="p.invoices.length">
          <h3 class="font-semibold text-sc-n900 mb-2">Recent invoices</h3>
          <div class="overflow-x-auto"><table class="sc-table">
            <thead><tr><th>Invoice</th><th>Child</th><th class="text-right">Total</th><th>Status</th></tr></thead>
            <tbody>
              <tr v-for="(i,j) in p.invoices" :key="j">
                <td class="tnum">{{ i.invoice_no }}</td><td>{{ i.child }}</td>
                <td class="text-right tnum">{{ money(i.total) }}</td>
                <td><span :class="i.status==='PAID' ? 'sc-chip-success' : 'sc-chip-warning'">{{ i.status.toLowerCase() }}</span></td>
              </tr>
            </tbody>
          </table></div>
        </section>

        <section v-if="p.memos.length">
          <h3 class="font-semibold text-sc-n900 mb-2">Recent notes sent</h3>
          <div v-for="(m,i) in p.memos" :key="i" class="border-l-2 border-sc-orange pl-2 mb-2">
            <span class="sc-chip-honey">{{ m.type.replace('_',' ').toLowerCase() }}</span>
            <span class="text-[12px] text-sc-n500"> · {{ m.child }}</span>
            <p class="text-[13px] text-sc-n700">{{ m.body }}</p>
          </div>
        </section>
      </div>
    </aside>
  </div>
</template>
