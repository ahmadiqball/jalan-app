<script setup lang="ts">
/**
 * The menu visitors see on every public page (landing, Tentang, Panduan, Kurasi,
 * Rute, Paket, Syarat, Privasi): one floating pill with the same links in the same
 * order, the current page marked, a hamburger below 1024px. Signed-in people get
 * the app's own bar instead (LayoutTopBar).
 */
const route = useRoute()
const localePath = useLocalePath()
const session = useSessionStore()
const appHref = computed(() => localePath(session.authed ? '/beranda' : '/masuk'))

const links = [
  { key: 'features', to: '/#fitur', label: 'landing.nav.features' },
  { key: 'routes', to: '/rute', label: 'nav.templates' },
  { key: 'guides', to: '/kurasi', label: 'landing.nav.guides' },
  { key: 'plans', to: '/langganan', label: 'landing.nav.pricing' },
  { key: 'help', to: '/panduan', label: 'guide.help' },
] as const
const href = (to: string) => (to.startsWith('/#') ? localePath('/') + to.slice(1) : localePath(to))
const isOn = (to: string) => {
  if (to.startsWith('/#')) return false
  const p = localePath(to)
  return route.path === p || route.path.startsWith(p + '/')
}

const open = ref(false)
watch(() => route.fullPath, () => { open.value = false })
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') open.value = false }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <!-- floats as a pill over the page, so a page's sky can run to the top edge -->
  <header data-topbar class="sticky top-0 z-[60] pt-[calc(var(--safe-t)+8px)] px-3 md:px-6 h-[var(--topbar-h)] pointer-events-none">
    <div class="nav-pill pointer-events-auto max-w-[1200px] mx-auto pl-3.5 pr-1.5 md:pl-5 md:pr-2 h-12 flex gap-2 md:gap-5 items-center">
      <NuxtLink :to="localePath('/')" class="shrink-0 flex items-center" :aria-label="$t('visitorNav.home')">
        <CoreLogo :size="28" :text-size="19" variant="ink" :weight="800" />
      </NuxtLink>
      <nav :aria-label="$t('landing.nav.menu')" class="flex-1 hidden lg:flex gap-1 whitespace-nowrap items-center justify-center text-[14px] font-600">
        <NuxtLink v-for="l in links" :key="l.key" :to="href(l.to)" class="vb-link" :class="{ on: isOn(l.to) }" :aria-current="isOn(l.to) ? 'page' : undefined">{{ $t(l.label) }}</NuxtLink>
      </nav>
      <div class="ml-auto lg:ml-0 flex gap-1.5 sm:gap-3 items-center shrink-0">
        <LayoutLangSwitch />
        <NuxtLink :to="appHref" class="text-[14px] font-600 text-ink hover:text-teal-700 px-1 hidden sm:block transition-colors">{{ $t('landing.nav.signin') }}</NuxtLink>
        <NuxtLink :to="appHref" class="bg-primary hover:bg-primary-hover text-white hover:text-white rounded-btn h-9 sm:h-10 px-3.5 sm:px-5 inline-flex items-center text-[13px] sm:text-[14px] font-600 whitespace-nowrap transition-colors">{{ $t('landing.nav.tryFree') }}</NuxtLink>
        <button
          type="button"
          class="lg:hidden w-10 h-10 rounded-full flex items-center justify-center text-ink hover:bg-sand-100 transition-colors"
          :aria-label="$t('landing.nav.menu')"
          :aria-expanded="open"
          aria-controls="visitor-menu"
          @click="open = !open"
        >
          <i :class="open ? 'i-lucide-x' : 'i-lucide-menu'" class="text-[20px]" aria-hidden="true" />
        </button>
      </div>
    </div>
    <nav v-show="open" id="visitor-menu" :aria-label="$t('landing.nav.menu')" class="nav-menu pointer-events-auto lg:hidden mt-2 px-4 py-2">
      <ul class="flex flex-col">
        <li v-for="l in links" :key="l.key">
          <NuxtLink :to="href(l.to)" class="vb-mlink" :class="{ on: isOn(l.to) }" :aria-current="isOn(l.to) ? 'page' : undefined" @click="open = false">{{ $t(l.label) }}</NuxtLink>
        </li>
        <li class="border-t border-sand-line mt-2 pt-2"><NuxtLink :to="localePath('/tentang')" class="vb-mlink" :class="{ on: isOn('/tentang') }" @click="open = false">{{ $t('about.nav') }}</NuxtLink></li>
        <li><NuxtLink :to="appHref" class="vb-mlink font-700" @click="open = false">{{ $t('landing.nav.signin') }}</NuxtLink></li>
      </ul>
    </nav>
  </header>
</template>

<style scoped>
.vb-link { padding: 7px 12px; border-radius: 999px; color: #33474C; transition: background .15s, color .15s; }
.vb-link:hover { background: #F2EEE4; color: #10262B; }
.vb-link.on { background: #0E6E76; color: #fff; }
.vb-mlink { display: flex; align-items: center; height: 48px; font-size: 16px; font-weight: 500; color: #10262B; }
.vb-mlink:hover { color: #0E6E76; }
.vb-mlink.on { color: #0E6E76; font-weight: 800; }
.vb-link:focus-visible, .vb-mlink:focus-visible { outline: 2px solid #0E6E76; outline-offset: 2px; }
</style>
