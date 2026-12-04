<script setup lang="ts">
const ui = useUiStore()
const route = useRoute()
const localePath = useLocalePath()

const session = useSessionStore()
// signed out, app links would only bounce to the login page: show what a visitor can open
const nav = computed(() => (session.authed
  ? [
      { key: 'home', to: '/beranda' },
      { key: 'guides', to: '/kurasi' },
      { key: 'templates', to: '/rute' },
      { key: 'archive', to: '/arsip' },
    ]
  : [
      { key: 'guides', to: '/kurasi' },
      { key: 'templates', to: '/rute' },
      { key: 'plans', to: '/langganan' },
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
    </ClientOnly>

    <!-- the session lives in localStorage, so who's signed in is only known on the client -->
    <ClientOnly>
    <div v-if="!session.authed" class="ml-auto flex items-center gap-2 sm:gap-3">
      <LayoutLangSwitch />
      <NuxtLink :to="localePath('/masuk')"><CoreButton variant="primary" class="!px-4 !py-[8px] !text-[14px] !rounded-pill">{{ $t('nav.signIn') }}</CoreButton></NuxtLink>
    </div>
    <div v-else class="ml-auto flex items-center gap-2 sm:gap-3">
      <div
        class="hidden xl:flex items-center gap-2 w-[220px] bg-white/70 border border-sand-line2 rounded-pill px-4 py-[7px] text-[14px] text-muted"
      >
        <i class="i-lucide-search text-[16px]" />
        {{ $t('nav.search') }}
      </div>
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
