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
  <header
    data-topbar
    class="topbar-material h-[var(--topbar-h)] pt-[var(--safe-t)] shrink-0 border-b border-sand-line flex items-center gap-2 sm:gap-3 md:gap-[26px] px-3 sm:px-4 md:px-8 sticky top-0 z-40"
  >
    <NuxtLink :to="localePath(session.authed ? '/beranda' : '/')" class="shrink-0 flex items-center">
      <CoreLogo :size="34" :text="false" class="sm:hidden" />
      <CoreLogo :size="40" class="hidden sm:block" />
    </NuxtLink>

    <nav class="hidden lg:flex gap-1 text-[14px] font-600">
      <NuxtLink
        v-for="n in nav"
        :key="n.to"
        :to="localePath(n.to)"
        class="rounded-pill px-4 py-2 whitespace-nowrap transition-colors"
        :class="isActive(n.to) ? 'bg-teal-100 text-teal-700' : 'text-ink-2 hover:bg-sand-100'"
      >
        {{ $t('nav.' + n.key) }}
      </NuxtLink>
    </nav>

    <!-- the session lives in localStorage, so who's signed in is only known on the client -->
    <ClientOnly>
    <div v-if="!session.authed" class="ml-auto flex items-center gap-2 sm:gap-3">
      <LayoutLangSwitch />
      <NuxtLink :to="localePath('/masuk')"><CoreButton variant="primary" class="!px-4 !py-[10px] !text-[14px]">{{ $t('nav.signIn') }}</CoreButton></NuxtLink>
    </div>
    <div v-else class="ml-auto flex items-center gap-2 sm:gap-3">
      <div
        class="hidden xl:flex items-center gap-2 w-[230px] bg-paper border border-sand-line2 rounded-btn px-4 py-[9px] text-[14px] text-muted"
      >
        <i class="i-lucide-search text-[16px]" />
        {{ $t('nav.search') }}
      </div>
      <!-- desktop-only controls; on mobile these live in the profile menu -->
      <div class="hidden lg:flex items-center gap-3">
        <LayoutLangSwitch />
        <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="openNewTrip">
          <i class="i-lucide-plus" aria-hidden="true" />
          <span>{{ $t('nav.newTrip') }}</span>
        </CoreButton>
      </div>
      <LayoutUserMenu />
    </div>
    </ClientOnly>
  </header>
</template>
