<script setup lang="ts">
const ui = useUiStore()
const route = useRoute()
const localePath = useLocalePath()

const session = useSessionStore()
// signed out, app links would only bounce to the login page: show what a visitor can open
const nav = computed(() => (session.authed
  ? [
      { key: 'home', to: '/beranda', icon: 'i-lucide-house' },
      { key: 'guides', to: '/kurasi', icon: 'i-lucide-compass' },
      { key: 'templates', to: '/rute', icon: 'i-lucide-book-open' },
      { key: 'archive', to: '/arsip', icon: 'i-lucide-archive' },
    ]
  : [
      { key: 'guides', to: '/kurasi', icon: 'i-lucide-compass' },
      { key: 'templates', to: '/rute', icon: 'i-lucide-book-open' },
      { key: 'plans', to: '/langganan', icon: 'i-lucide-ticket' },
    ]))
const isActive = (to: string) => {
  const p = localePath(to)
  return route.path === p || route.path.startsWith(p + '/')
}

async function openNewTrip() {
  if (!isActive('/beranda')) await navigateTo(localePath('/beranda'))
  ui.showNewTrip = true
}
</script>

<template>
  <!-- height grows by the top safe-area inset, so the bar paints under the
       status bar / notch while its content stays clear of it -->
  <!-- a floating pill, like the landing's; the bar keeps its full height
       (--topbar-h) so sticky offsets below it stay right -->
  <header
    data-topbar
    class="h-[var(--topbar-h)] pt-[calc(var(--safe-t)+8px)] pb-2 px-2 sm:px-3 md:px-6 shrink-0 sticky top-0 z-40 pointer-events-none"
  >
    <div class="nav-pill pointer-events-auto h-full max-w-[1400px] mx-auto flex items-center gap-2 sm:gap-3 md:gap-[22px] pl-3 pr-1.5 sm:pl-4 sm:pr-2 md:pl-5">
    <NuxtLink :to="localePath(session.authed ? '/beranda' : '/')" class="shrink-0 flex items-center">
      <CoreLogo :size="30" :text="false" class="sm:hidden" />
      <CoreLogo :size="34" class="hidden sm:block" />
    </NuxtLink>

    <!-- who's signed in is only known on the client: rendering the links on the
         server would hydrate the active pill onto the wrong link -->
    <ClientOnly>
    <nav class="hidden lg:flex gap-1 text-[14px] font-600">
      <NuxtLink
        v-for="n in nav"
        :key="n.to"
        :to="localePath(n.to)"
        class="rounded-pill px-4 py-[7px] whitespace-nowrap transition-colors"
        :class="isActive(n.to) ? 'bg-teal-700 text-white hover:text-white' : 'text-ink-2 hover:bg-sand-100'"
      >
        {{ $t('nav.' + n.key) }}
      </NuxtLink>
    </nav>
    <!-- phones and tablets: the same places as icons; the one you're on shows its name -->
    <nav class="lg:hidden flex items-center gap-[2px] shrink-0" :aria-label="$t('nav.menu')">
      <NuxtLink
        v-for="n in nav"
        :key="n.to"
        :to="localePath(n.to)"
        class="mnav"
        :class="{ on: isActive(n.to) }"
        :aria-label="$t('nav.' + n.key)"
        :aria-current="isActive(n.to) ? 'page' : undefined"
      >
        <i :class="n.icon" class="text-[18px] shrink-0" aria-hidden="true" /><span class="mnav-l">{{ $t('nav.' + n.key) }}</span>
      </NuxtLink>
    </nav>
    </ClientOnly>

    <!-- the session lives in localStorage, so who's signed in is only known on the client -->
    <ClientOnly>
    <div v-if="!session.authed" class="ml-auto flex items-center gap-2 sm:gap-3">
      <span class="hidden sm:block"><LayoutLangSwitch /></span>
      <NuxtLink :to="localePath('/masuk')"><CoreButton variant="primary" class="!px-4 !py-[8px] !text-[14px] !rounded-pill">{{ $t('nav.signIn') }}</CoreButton></NuxtLink>
    </div>
    <div v-else class="ml-auto flex items-center gap-2 sm:gap-3">
      <!-- desktop-only controls; on mobile these live in the profile menu -->
      <div class="hidden lg:flex items-center gap-3">
        <LayoutLangSwitch />
        <CoreButton variant="primary" class="!px-4 !py-[8px] !text-[14px] !rounded-pill" @click="openNewTrip">
          <i class="i-lucide-plus" aria-hidden="true" />
          <span>{{ $t('nav.newTrip') }}</span>
        </CoreButton>
      </div>
      <LayoutUserMenu />
    </div>
    </ClientOnly>
    </div>
  </header>
</template>

<style scoped>
.mnav { display: inline-flex; align-items: center; gap: 6px; height: 38px; min-width: 38px; padding: 0 10px; justify-content: center; border-radius: 999px; color: #33474C; font-size: 13.5px; font-weight: 700; white-space: nowrap; transition: background .15s, color .15s; }
.mnav:hover { background: #F2EEE4; color: #10262B; }
.mnav.on { background: #0E6E76; color: #fff; }
.mnav-l { display: none; }
.mnav.on .mnav-l { display: inline; }
@media (max-width: 359px) { .mnav { padding: 0 8px; } .mnav.on .mnav-l { display: none; } }
</style>
