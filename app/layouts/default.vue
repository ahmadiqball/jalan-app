<template>
  <!-- 100dvh: tracks the visible area as the mobile URL bar shows/hides (100vh overflows it) -->
  <div class="min-h-[100dvh] flex flex-col paper-map overflow-x-clip">
    <LayoutTopBar />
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
