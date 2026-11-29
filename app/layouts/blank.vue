<template>
  <div class="min-h-[100dvh] bg-paper">
    <CorePwaStatus />
    <slot />
    <CoreConfirm />
    <CoreAccountLoading />
    <CoreToast />
  </div>
</template>
