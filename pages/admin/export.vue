<script setup>
definePageMeta({ title: 'Export' })
const { user } = useAuth()
if (user.value?.role !== 'ADMIN') await navigateTo(user.value?.role === 'TEACHER' ? '/teacher' : '/login')
const reports = [
  { key: 'children', label: 'Children', note: 'Every child with classroom, guardian and health flags.' },
  { key: 'attendance', label: 'Attendance register', note: 'Per child per day, with the entry method and who recorded it.' },
  { key: 'staff', label: 'Staff', note: 'Teachers and admins with their classroom assignments.' },
  { key: 'classrooms', label: 'Classrooms', note: 'Rooms, programs, capacity and enrolment.' },
  { key: 'audit', label: 'Audit log', note: 'Admin only. Exporting this is itself audited.' },
]
</script>
<template>
  <div class="space-y-4 max-w-4xl">
    <h1 class="text-xl font-semibold">Export</h1>
    <p class="sc-hint">ID numbers are masked in every export. A full-ID export needs a reason and is recorded in the audit log. Files carry a PDPA confidentiality footer.</p>
    <div class="grid sm:grid-cols-2 gap-4">
      <div v-for="r in reports" :key="r.key" class="sc-card p-4 flex flex-col">
        <h2 class="font-semibold text-sc-n900">{{ r.label }}</h2>
        <p class="sc-hint flex-1 mt-1 mb-3">{{ r.note }}</p>
        <div class="flex gap-2">
          <a :href="`/api/admin/export?report=${r.key}`" class="sc-btn-secondary flex-1">↧ Excel</a>
          <a v-if="['children'].includes(r.key)" :href="`/api/admin/export?report=${r.key}&format=import`"
             class="sc-btn-secondary flex-1" title="Same columns as the import template">↧ Import format</a>
        </div>
      </div>
    </div>
  </div>
</template>
