import process from 'node:process'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  runtimeConfig: {
    public: {
      backendHost: process.env.BACKEND_HOST || 'localhost:3000',
      ledgerKeyDays: 0
    }
  },
  colorMode: {
    preference: 'system',
    fallback: 'light',
    storage: 'cookie',
    storageKey: 'holder_mode'
  },
  devtools: { enabled: true },
  icon: {
    clientBundle: { icons: ['lucide:x'] }
  },

  modules: [
    '@nuxt/ui',
    '@pinia/nuxt',
    '@nuxtjs/i18n'
    // 'nuxt-charts'
  ],
  css: ['~/assets/css/main.css'],
  alias: {
    '@shared': './components/shared',
    '@widgets': './components/widgets',
  },
  nitro: {
    preset: 'bun',
    node: true,
    inlineDynamicImports: true,
    serveStatic: 'inline',
    esbuild: {
      options: {
        target: 'esnext',
      },
    },
  },
  vite: {
    server: {
      watch: {
        usePolling: true,
      },
    },
  },
  i18n: {
    strategy: 'no_prefix',
    detectBrowserLanguage: false,
    locales: [{
      code: 'ru',
      name: 'Русский'
    }, {
      code: 'en',
      name: 'English'
    }],
    defaultLocale: 'ru',
    vueI18n: './i18n.config.ts'
  }
})
