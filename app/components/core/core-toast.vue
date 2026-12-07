<script setup lang="ts">
const ui = useUiStore()
</script>

<template>
  <Transition
    enter-active-class="anim-toast"
    leave-active-class="transition-opacity duration-200"
    leave-to-class="opacity-0"
  >
    <div
      v-if="ui.toast"
      role="status"
      aria-live="polite"
      class="fixed bottom-[calc(24px+var(--safe-b))] left-1/2 -translate-x-1/2 z-[90] bg-ink text-white rounded-pill px-5 py-3 text-[14px] font-600 shadow-[0_18px_40px_-20px_rgba(16,38,43,.6)]"
      :class="ui.toastAction ? 'flex items-center gap-4 w-max max-w-[calc(100vw-32px)] !rounded-[18px] !py-[10px] !pr-[10px]' : ''"
    >
      <span>{{ ui.toast }}</span>
      <button
        v-if="ui.toastAction"
        class="shrink-0 rounded-pill bg-white/15 px-[14px] py-[7px] text-[13.5px] font-700 text-[#BFE3DE] hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
        @click="ui.runToastAction()"
      >
        {{ ui.toastAction.label }}
      </button>
    </div>
  </Transition>
</template>
