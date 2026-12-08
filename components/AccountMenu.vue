<script setup>
const { user, logout } = useAuth()
const { t } = useLang()
const open = ref(false)
const initials = computed(() =>
  (user.value?.full_name || '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase())
const roleWord = computed(() => ({ ADMIN: t('account.admin'), TEACHER: t('account.teacher'), PARENT: t('account.parent') }))
function go(to) { open.value = false; navigateTo(to) }
</script>

<template>
  <div class="relative">
    <button class="flex items-center gap-2 h-9 pl-1 pr-2 rounded-md hover:bg-sc-n100 transition-colors"
            :aria-expanded="open" aria-haspopup="menu" @click="open = !open">
      <span class="w-7 h-7 rounded-full bg-sc-orange-700 text-white grid place-items-center text-[11px] font-semibold">
        {{ initials }}
      </span>
      <span class="hidden sm:block text-left leading-tight">
        <span class="block text-[13px] font-medium text-sc-n900 max-w-[9rem] truncate">{{ user?.full_name }}</span>
        <span class="block text-[11px] text-sc-n500">{{ roleWord[user?.role] || user?.role }}</span>
      </span>
      <span class="hidden min-[400px]:inline text-sc-n500 text-[10px]">▾</span>
    </button>

    <div v-if="open" class="fixed inset-0 z-40" @click="open = false" />
    <div v-if="open" role="menu" class="absolute right-0 top-11 w-60 max-w-[calc(100vw-1.5rem)] sc-card shadow-lg z-50 overflow-hidden">
      <div class="px-3 py-2.5 border-b border-sc-n200">
        <div class="text-[13px] font-semibold text-sc-n900 truncate">{{ user?.full_name }}</div>
        <div class="text-[12px] text-sc-n500 truncate">{{ user?.email }}</div>
      </div>
      <button class="w-full text-left px-3 py-2.5 text-[13px] hover:bg-sc-n50 flex items-center gap-2" @click="go('/profile')">
        <span class="w-4 text-center opacity-70">◎</span> {{ t('account.myProfile') }}
      </button>
      <button class="w-full text-left px-3 py-2.5 text-[13px] hover:bg-sc-n50 flex items-center gap-2" @click="go('/change-password')">
        <span class="w-4 text-center opacity-70">⚿</span> {{ t('account.changePassword') }}
      </button>
      <div class="border-t border-sc-n200">
        <button class="w-full text-left px-3 py-2.5 text-[13px] text-sc-danger-700 hover:bg-[#FCEAE7] flex items-center gap-2"
                @click="logout">
          <span class="w-4 text-center">⏻</span> {{ t('account.signOut') }}
        </button>
      </div>
    </div>
  </div>
</template>
