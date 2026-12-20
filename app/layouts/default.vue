<script setup lang="ts">
const session = useSessionStore()
const route = useRoute()
</script>

<template>
  <!-- 100dvh: tracks the visible area as the mobile URL bar shows/hides (100vh overflows it) -->
  <div class="min-h-[100dvh] flex flex-col paper-map overflow-x-clip">
    <!-- who's signed in is only known on the client (localStorage): the server draws the
         visitor menu on public pages and an empty bar elsewhere -->
    <ClientOnly>
      <LayoutTopBar v-if="session.authed" />
      <LayoutVisitorBar v-else />
      <template #fallback>
        <LayoutVisitorBar v-if="route.meta.public" />
        <div v-else class="h-[var(--topbar-h)] shrink-0" aria-hidden="true" />
      </template>
    </ClientOnly>
    <CorePwaStatus />
    <div class="flex-1 flex flex-col">
      <slot />
    </div>
    <CoreAccountLoading />
    <CoreToast />
    <CoreConfirm />
    <GuideAddToTrip />
  </div>
</template>
