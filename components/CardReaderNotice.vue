<script setup>
/**
 * "This tap did NOT count", in letters big enough to read from the door.
 *
 * Shown on any screen of the kiosk tablet when a card was read but nothing was recorded:
 * the tablet was not on Check-in, the network was down, the staff sign-in ran out, or the
 * server refused it. A child walking past a small grey message would think they were in;
 * this stays up until someone touches it, or for 15 seconds.
 */
const { t } = useLang()
const { user } = useAuth()
const route = useRoute()
const { reader, setFallback, notRecorded, warnNotRecorded } = useCardReader()
let timer = null

const isStaff = computed(() => ['SUPER_ADMIN', 'ADMIN', 'TEACHER'].includes(user.value?.role))

onMounted(() => setFallback(() => warnNotRecorded('wrongPage')))
onUnmounted(() => { setFallback(null); clearTimeout(timer) })

watch(notRecorded, (n) => {
  clearTimeout(timer)
  if (n) timer = setTimeout(() => { if (notRecorded.value?.at === n.at) notRecorded.value = null }, 15000)
})
function close() { notRecorded.value = null }

const why = computed(() => {
  const n = notRecorded.value
  if (!n) return ''
  if (n.kind === 'wrongPage') return route.path === '/login' ? t('cardReader.signInFirst') : t('cardReader.notHere')
  if (n.kind === 'offline') return t('cardReader.offline')
  if (n.kind === 'signedOut') return t('cardReader.signedOut')
  return n.message || t('kiosk.tapFailed')
})
const showOpenKiosk = computed(() => notRecorded.value?.kind === 'wrongPage' && isStaff.value && route.path !== '/kiosk')
</script>

<template>
  <Transition name="fade">
    <div v-if="notRecorded && (reader.native || notRecorded.kind !== 'wrongPage')"
         class="fixed inset-0 z-[90] grid place-items-center p-6 bg-black/40" role="alertdialog" aria-live="assertive"
         @click.self="close">
      <div class="sc-card shadow-xl p-8 max-w-lg w-full text-center border-4 border-sc-danger-700 bg-[#FCEAE7]">
        <div class="text-6xl mb-3" aria-hidden="true">✋</div>
        <div class="font-brand text-3xl text-sc-danger-700">{{ t('cardReader.notRecorded') }}</div>
        <p class="text-lg text-sc-danger-700 mt-2">{{ t('cardReader.seeTeacher') }}</p>
        <p class="text-[15px] text-sc-n700 mt-4">{{ why }}</p>
        <div class="flex flex-wrap justify-center gap-2 mt-6">
          <NuxtLink v-if="showOpenKiosk" to="/kiosk" class="sc-btn-primary h-12 px-6" @click="close">{{ t('cardReader.openKiosk') }}</NuxtLink>
          <button class="sc-btn-secondary h-12 px-6" @click="close">{{ t('common.close') }}</button>
        </div>
      </div>
    </div>
  </Transition>
</template>
