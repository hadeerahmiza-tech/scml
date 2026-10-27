<script setup>
const { t } = useLang()
definePageMeta({ title: 'nav.export' })
const { user } = useAuth()
if (!['ADMIN', 'SUPER_ADMIN'].includes(user.value?.role)) await navigateTo(user.value?.role === 'TEACHER' ? '/teacher' : '/login')
const reports = computed(() => [
  { key: 'children', label: t('export.reportChildren'), note: t('export.reportChildrenNote') },
  { key: 'attendance', label: t('export.reportAttendance'), note: t('export.reportAttendanceNote') },
  { key: 'staff', label: t('export.reportStaff'), note: t('export.reportStaffNote') },
  { key: 'classrooms', label: t('export.reportClassrooms'), note: t('export.reportClassroomsNote') },
  { key: 'audit', label: t('export.reportAudit'), note: t('export.reportAuditNote') },
])
</script>
<template>
  <div class="space-y-4 max-w-4xl">
    <h1 class="text-xl font-semibold">{{ t('export.title') }}</h1>
    <p class="sc-hint">{{ t('export.hint') }}</p>
    <div class="grid sm:grid-cols-2 gap-4">
      <div v-for="r in reports" :key="r.key" class="sc-card p-4 flex flex-col">
        <h2 class="font-semibold text-sc-n900">{{ r.label }}</h2>
        <p class="sc-hint flex-1 mt-1 mb-3">{{ r.note }}</p>
        <div class="flex gap-2">
          <a :href="`/api/admin/export?report=${r.key}`" class="sc-btn-secondary flex-1">↧ {{ t('export.excel') }}</a>
          <a v-if="['children'].includes(r.key)" :href="`/api/admin/export?report=${r.key}&format=import`"
             class="sc-btn-secondary flex-1" :title="t('export.importFormatTitle')">↧ {{ t('export.importFormat') }}</a>
        </div>
      </div>
    </div>
  </div>
</template>
