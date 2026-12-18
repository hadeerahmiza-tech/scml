<script setup>
/** One branch's bank account, as a parent is told to pay it. */
defineProps({ bank: { type: Object, default: () => ({}) } })
const { t } = useLang()
</script>

<template>
  <dl v-if="bank?.bank_account || bank?.duitnow"
      class="text-[14px] space-y-1 [&>div]:gap-3 [&_dd]:text-right [&_dd]:min-w-0 [&_dd]:break-words">
    <div class="flex justify-between"><dt class="text-sc-n500">{{ t('fees.bank') }}</dt><dd class="font-medium">{{ bank.bank_name }}</dd></div>
    <div class="flex justify-between"><dt class="text-sc-n500">{{ t('fees.accountName') }}</dt><dd class="font-medium">{{ bank.bank_holder }}</dd></div>
    <div class="flex justify-between"><dt class="text-sc-n500">{{ t('fees.accountNumber') }}</dt><dd class="font-medium tnum">{{ bank.bank_account }}</dd></div>
    <div v-if="bank.duitnow" class="flex justify-between"><dt class="text-sc-n500">{{ t('fees.duitnow') }}</dt><dd class="font-medium tnum">{{ bank.duitnow }}</dd></div>
  </dl>
  <p v-else class="text-[13px] text-sc-warning-700">⚠ {{ t('fees.noBank') }}</p>
</template>
