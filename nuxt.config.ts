// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // SSR on: shell renders on the server; the persisted trip store hydrates
  // client-side (localStorage has no server equivalent). Real server data fetch
  // is a later, clean addition.
  ssr: true,

  // Cache public, read-only content on the server/CDN (swr: serve fast, revalidate
  // in the background). User- and admin-specific routes are never cached.
  routeRules: {
    '/api/guides': { cache: { maxAge: 120, swr: true } },
    '/api/guides/**': { cache: { maxAge: 120, swr: true } },
    '/api/places/**': { cache: { maxAge: 120, swr: true } },
    '/api/templates': { cache: { maxAge: 120, swr: true } },
    // renamed sections: keep old links working
    '/guides': { redirect: { to: '/kurasi', statusCode: 301 } },
    '/guides/**': { redirect: { to: '/kurasi/**', statusCode: 301 } },
    '/template': { redirect: { to: '/rute', statusCode: 301 } },
    '/en/guides': { redirect: { to: '/en/kurasi', statusCode: 301 } },
    '/en/guides/**': { redirect: { to: '/en/kurasi/**', statusCode: 301 } },
    '/en/template': { redirect: { to: '/en/rute', statusCode: 301 } },
  },

  modules: [
    '@unocss/nuxt',
    '@nuxt/fonts',
    '@pinia/nuxt',
    'pinia-plugin-persistedstate/nuxt',
    'reka-ui/nuxt',
    '@nuxtjs/i18n',
    '@vite-pwa/nuxt',
  ],

  // Installable PWA. Same codebase as the web app: a deploy updates both.
  // The SW (app/service-worker/sw.ts) caches the shell + pages the user has
  // seen; trips already persist in localStorage, so the app opens offline with
  // the last loaded data. New versions wait for the user's tap (prompt), see
  // components/core/core-pwa-status.vue.
  pwa: {
    strategies: 'buildSW',
    filename: 'sw.js',
    registerType: 'prompt',
    maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    buildSW: {
      swSrc: 'app/service-worker/sw.ts',
      // app shell only — the 21MB of /img photos are cached on first view instead
      // (logo PNGs are big and get cached on first view by the image route)
      globPatterns: ['_nuxt/**/*.{js,css}', '_fonts/*.woff2', 'offline.html', 'pwa/icon-192.png', 'favicon/favicon-*.png'],
      globIgnores: ['**/node_modules/**'],
      // Own transform instead of the module's default, which rewrites
      // "offline.html" to "offline" — a URL the server 404s, failing the whole
      // SW install. Keeps the module's other rule: never precache
      // builds/latest.json (Nuxt polls it to detect new deploys).
      manifestTransforms: [
        async entries => ({
          manifest: entries.filter(e => !e.url.endsWith('builds/latest.json')),
          warnings: [],
        }),
      ],
    },
    manifest: {
      id: '/',
      name: 'Kelana',
      short_name: 'Kelana',
      description: 'Rencana jalan, anggaran, dan barang di satu tempat.',
      lang: 'id',
      start_url: '/beranda',
      scope: '/',
      display: 'standalone',
      background_color: '#FBFAF5',
      theme_color: '#FFFFFF',
      categories: ['travel', 'lifestyle'],
      icons: [
        { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/pwa/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
        { src: '/pwa/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    client: { installPrompt: false, periodicSyncForUpdates: 60 * 60 },
    devOptions: { enabled: false },
  },

  // Indonesian at the root (default, no prefix); English under /en.
  i18n: {
    strategy: 'prefix_except_default',
    defaultLocale: 'id',
    locales: [
      { code: 'id', name: 'Indonesia', language: 'id-ID', file: 'id.json' },
      { code: 'en', name: 'English', language: 'en-US', file: 'en.json' },
    ],
    detectBrowserLanguage: false,
  },

  // dev only: let the payment provider reach the local server through a Cloudflare tunnel
  vite: {
    server: { allowedHosts: ['.trycloudflare.com'] },
  },

  css: [
    '@unocss/reset/tailwind.css',
    '~/designs/tokens.css',
    '~/designs/base.css',
    '~/designs/scrapbook.css',
  ],

  runtimeConfig: {
    // server-only (service role). Required, in dev too.
    supabaseUrl: '', // NUXT_SUPABASE_URL
    supabaseServiceKey: '', // NUXT_SUPABASE_SERVICE_KEY (secret, never client)
    adminEmails: '', // NUXT_ADMIN_EMAILS — comma-separated admin emails
    // payments: DOKU when both its keys are set, else Midtrans
    dokuClientId: '', // NUXT_DOKU_CLIENT_ID
    dokuSecretKey: '', // NUXT_DOKU_SECRET_KEY (secret, never client)
    dokuProduction: false, // NUXT_DOKU_PRODUCTION — true for live payments
    midtransServerKey: '', // NUXT_MIDTRANS_SERVER_KEY (secret, never client)
    midtransProduction: false, // NUXT_MIDTRANS_PRODUCTION — true for live payments
    // email (docs/email-setup.md). Empty key => nothing is sent to Brevo.
    brevoApiKey: '', // NUXT_BREVO_API_KEY (secret, never client)
    brevoListNewsletter: '', // NUXT_BREVO_LIST_NEWSLETTER — Brevo list id for "Kabar Kelana"
    brevoListPromos: '', // NUXT_BREVO_LIST_PROMOS — Brevo list id for "Promo"
    brevoWebhookSecret: '', // NUXT_BREVO_WEBHOOK_SECRET (secret) — sent by Brevo in X-Kelana-Webhook
    mailFrom: 'halo@bersamakelana.com', // NUXT_MAIL_FROM — sender address (verified in Brevo)
    inviteEmails: '', // NUXT_INVITE_EMAILS=on — email people added on the Anggota tab
    welcomeEmails: '', // NUXT_WELCOME_EMAILS=on — one welcome email right after sign-up (needs migration 0016)
    public: {
      // development | staging | production (unset = production). Gates dev-only tools such as deleting an account.
      env: 'production', // NUXT_PUBLIC_ENV
      // client auth. Required, in dev too.
      supabaseUrl: '', // NUXT_PUBLIC_SUPABASE_URL
      supabaseAnonKey: '', // NUXT_PUBLIC_SUPABASE_ANON_KEY
      // Google Maps Embed API key. Empty => embeds fall back to free "open in
      // Maps" deep links (no key, no cost). The Embed API itself is free.
      googleMapsKey: '', // NUXT_PUBLIC_GOOGLE_MAPS_KEY
    },
  },

  fonts: {
    families: [
      { name: 'Plus Jakarta Sans', provider: 'google', weights: [400, 500, 600, 700, 800] },
      { name: 'Bricolage Grotesque', provider: 'google', weights: [400, 500, 600, 700] },
    ],
  },

  app: {
    head: {
      htmlAttrs: { lang: 'id' },
      title: 'Kelana',
      meta: [
        // viewport-fit=cover: paint under the notch, pad content with env(safe-area-*).
        // resizes-content: the Android keyboard shrinks the layout, so dvh tracks it.
        // Zoom stays enabled (no maximum-scale): inputs are 16px on touch instead.
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' },
        { name: 'description', content: 'Rencana jalan, anggaran, dan barang di satu tempat.' },
        // matches the white top bar, so the status bar blends into the app
        { name: 'theme-color', content: '#FFFFFF' },
        { name: 'color-scheme', content: 'light' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-title', content: 'Kelana' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'format-detection', content: 'telephone=no' },
      ],
      link: [
        { rel: 'icon', type: 'image/x-icon', href: '/favicon/favicon.ico' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon/favicon-16x16.png' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/pwa/apple-touch-icon.png' },
        // manifest link is injected by <NuxtPwaManifest /> in app.vue
      ],
    },
  },
})
