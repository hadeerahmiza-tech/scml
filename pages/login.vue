<script setup>
// Its own page rather than the auth layout: the playground fills the screen behind the form.
definePageMeta({ layout: false })
const { login, user } = useAuth()
const route = useRoute()
const { t } = useLang()
const { data: publicSettings } = await usePublicSettings()
const email = ref(''); const password = ref(''); const err = ref(''); const busy = ref(false)
const showPw = ref(false); const forgot = ref(false)
// the open part of the frame beside the form, where the playground is staged
const stage = ref(null)
const greetings = computed(() => [t('loginPage.greetHi'), t('loginPage.greetPlay'), t('loginPage.greetYay')])
const cfg = useRuntimeConfig().public
// Only the letters of "Selamat Datang" and "Welcome", so the script face costs a few kilobytes.
useHead({ link: [{ rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Pacifico&display=swap&text=SelamtDngWco%20' }] })
const demos = [
  { role: 'ADMIN', name: 'Puan Rosnah', email: 'admin@sicomel.test', password: 'Admin@123' },
  { role: 'TEACHER', name: 'Cikgu Aina', email: 'teacher@sicomel.test', password: 'Teacher@123' },
  { role: 'PARENT', name: 'Encik Hafiz', email: 'parent@sicomel.test', password: 'Parent@123' },
]
function fill(d, go = false) {
  email.value = d.email; password.value = d.password; err.value = ''
  if (go) submit()
}
// On the kiosk tablet (the Si Comel Kiosk app), a staff card tapped here opens Check-in
// under that person's name, without a password, if an admin has approved this tablet.
const { reader, listenForCards } = useCardReader()
const { data: tablet } = await useFetch('/api/kiosk/tablet', { default: () => ({ approved: false }) })
async function cardSignIn(uid) {
  if (busy.value) return
  err.value = ''; busy.value = true
  try {
    const res = await $fetch('/api/auth/card-login', { method: 'POST', body: { uid } })
    user.value = res.user
    await navigateTo('/kiosk')
  } catch (e) { err.value = e?.data?.message || t('loginPage.couldNotSignIn') }
  finally { busy.value = false }
}
let stopListening = null
onMounted(() => { stopListening = listenForCards(cardSignIn) })
onUnmounted(() => stopListening?.())

async function submit() {
  err.value = ''; busy.value = true
  try { await login(email.value, password.value, route.query.next) }
  catch (e) { err.value = e?.data?.message || t('loginPage.couldNotSignIn') }
  finally { busy.value = false }
}
</script>

<template>
  <div data-skin="family" class="relative min-h-[100dvh] overflow-hidden sm:flex sm:flex-col">
    <!-- The playground: a strip above the form on a phone, the whole page behind it from sm up.
         The gradient is the sky until the canvas paints. -->
    <div class="absolute inset-x-0 top-0 h-52 bg-gradient-to-b from-sky-400 via-sky-200 to-green-400 sm:fixed sm:inset-0 sm:h-auto">
      <PlaygroundBackdrop :stage="stage" :greetings="greetings" />
    </div>

    <!-- Clicks fall through to the playground everywhere but the card. On a wide touch
         screen (a tablet) the playground beside the card runs the full height, unframed. -->
    <main class="relative pointer-events-none px-4 pt-48 pb-8 sm:flex-1 sm:flex sm:items-center sm:px-8 sm:py-10
                 lg:[@media(hover:none)]:items-stretch lg:[@media(hover:none)]:py-0">
      <div class="relative w-full max-w-6xl mx-auto flex justify-center lg:justify-start">
        <!-- a white frame that runs on from the card around the playground, where there is a mouse -->
        <div aria-hidden="true" class="hidden lg:[@media(hover:hover)]:block absolute inset-0 rounded-[36px] border-[3px] border-white/80" />

        <section class="pointer-events-auto relative w-full max-w-[440px] lg:shrink-0 lg:min-h-[580px] flex flex-col justify-center
                        bg-white rounded-[28px] lg:rounded-[36px] lg:[@media(hover:hover)]:rounded-r-none border border-white
                        shadow-xl shadow-sky-900/10 p-6 sm:p-9 lg:[@media(hover:none)]:self-center">
          <div class="flex items-center justify-between gap-3">
            <img src="/img/logo/sicomel-logo-transparent.png" alt="Si Comel" class="h-12 w-auto" />
            <LanguageToggle :persist="false" />
          </div>

          <h1 class="mt-6 font-['Pacifico',cursive] font-normal text-[38px] sm:text-[44px] leading-[1.2]">
            <span class="text-sky-600">{{ t('loginPage.welcome1') }}</span><span class="text-sc-orange-600">{{ t('loginPage.welcome2') }}</span>
          </h1>
          <p class="mt-2 text-[15px] text-sc-n700">{{ t('login.title', { name: publicSettings?.group_name || 'Si Comel' }) }}</p>

          <p v-if="reader.native && tablet?.approved"
             class="mt-5 rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-[14px] text-sky-900">
            💳 {{ t('loginPage.tapCard') }}
          </p>

          <form class="mt-6 space-y-4" @submit.prevent="submit">
            <div>
              <label class="sc-label" for="email">{{ t('login.email') }}</label>
              <input id="email" v-model="email" type="email" class="sc-input h-12 rounded-xl bg-sc-n50 focus:bg-white"
                     autocomplete="username" required />
            </div>
            <div>
              <div class="flex items-center justify-between mb-1.5">
                <label class="sc-label !mb-0" for="pw">{{ t('login.password') }}</label>
                <button type="button" class="text-[13px] font-semibold text-sc-orange-700 hover:underline"
                        :aria-expanded="forgot" @click="forgot = !forgot">{{ t('loginPage.forgot') }}</button>
              </div>
              <div class="relative">
                <input id="pw" v-model="password" :type="showPw ? 'text' : 'password'"
                       class="sc-input h-12 rounded-xl bg-sc-n50 focus:bg-white pr-12" autocomplete="current-password" required />
                <button type="button" class="absolute inset-y-0 right-0 w-12 grid place-items-center text-sc-n500 hover:text-sc-n900"
                        :aria-label="t(showPw ? 'loginPage.hidePassword' : 'loginPage.showPassword')" :aria-pressed="showPw"
                        @click="showPw = !showPw">
                  <IconView :size="18" :slashed="showPw" />
                </button>
              </div>
              <p v-if="forgot" class="sc-hint mt-1.5">{{ t('loginPage.forgotHint') }}</p>
            </div>
            <p v-if="err" class="sc-chip-danger w-full justify-start">⚠ {{ err }}</p>
            <button class="sc-btn-primary w-full h-12 rounded-xl text-[15px] shadow-lg shadow-sc-orange-700/25" :disabled="busy">
              {{ busy ? t('login.signingIn') : t('login.signIn') }}
            </button>
          </form>

          <div v-if="cfg.demoLogin" class="mt-6">
            <div class="flex items-center gap-3 mb-3 text-[12px] text-sc-n500">
              <div class="h-px flex-1 bg-sc-n200" />{{ t('loginPage.demoAccounts') }}<div class="h-px flex-1 bg-sc-n200" />
            </div>
            <div class="grid grid-cols-3 gap-2">
              <button v-for="d in demos" :key="d.role" type="button"
                class="rounded-xl border border-sc-n200 bg-white p-3 text-left hover:border-sc-orange transition-colors"
                @click="fill(d)" @dblclick="fill(d, true)">
                <div class="text-[13px] font-semibold text-sc-n900">{{ t('roleName.' + d.role) }}</div>
                <div class="text-[11px] text-sc-n500 truncate">{{ d.name }}</div>
                <div class="text-[11px] text-sc-orange-700 mt-1">{{ t('loginPage.tapToFill') }}</div>
              </button>
            </div>
            <p class="sc-hint text-center mt-2">{{ t('loginPage.tapHint') }}</p>
          </div>
        </section>

        <div ref="stage" aria-hidden="true" class="hidden lg:block flex-1" />

        <!-- only where there is a mouse to move, and motion to see -->
        <p class="hidden lg:[@media(hover:hover)_and_(prefers-reduced-motion:no-preference)]:inline-flex absolute bottom-5 right-6
                  items-center gap-2 rounded-full bg-white/85 backdrop-blur px-3.5 py-1.5 text-[12px] font-medium text-sc-n700 shadow-sm">
          🐝 {{ t('loginPage.playHint') }}
        </p>
      </div>
    </main>
  </div>
</template>
