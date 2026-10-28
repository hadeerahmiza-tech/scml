export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  devtools: { enabled: false },
  modules: ['@nuxtjs/tailwindcss'],
  nitro: {
    preset: process.env.VERCEL ? 'vercel' : undefined,
    // sharp and the Prisma engine are native; keep them out of the bundler
    externals: { external: ['sharp', '@prisma/client', '.prisma/client'] },
    // Lets the Prisma branch filter reach the current request from inside the client
    // extension, and from the service modules that are never handed the event.
    experimental: { asyncContext: true },
  },
  css: ['~/assets/css/main.css'],
  // The Photos tab became Activities; links already sent in notifications still land.
  routeRules: { '/parent/photos': { redirect: '/parent/activities' } },
  runtimeConfig: {
    jwtSecret: process.env.JWT_SECRET || 'dev-secret',
    public: {
      appName: process.env.NUXT_PUBLIC_APP_NAME || 'Taska Si Comel',
      demoLogin: process.env.NUXT_PUBLIC_DEMO_LOGIN === 'true',
      deviceSimulator: process.env.NUXT_PUBLIC_DEVICE_SIMULATOR === 'true',
    },
  },
  app: {
    head: {
      title: 'Si Comel',
      link: [
        { rel: 'icon', href: '/img/logo/sicomel-mark.png' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Baloo+2:wght@600;700&display=swap' },
      ],
    },
  },
})
