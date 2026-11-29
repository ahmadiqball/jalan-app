<script setup lang="ts">
/**
 * PWA status, two quiet signals:
 *  - offline strip: the app keeps working on the last loaded data, so say so
 *    instead of letting saves fail silently.
 *  - update card: a new deploy is waiting. We never reload on our own (the user
 *    may be mid-edit); they tap "Muat ulang" when ready.
 */
const { $pwa } = useNuxtApp()
const online = ref(true)
const showBackOnline = ref(false)
let backTimer: ReturnType<typeof setTimeout> | undefined

function sync() {
  const was = online.value
  online.value = navigator.onLine
  if (!was && online.value) {
    showBackOnline.value = true
    clearTimeout(backTimer)
    backTimer = setTimeout(() => (showBackOnline.value = false), 2400)
  }
}

onMounted(() => {
  online.value = navigator.onLine
  window.addEventListener('online', sync)
  window.addEventListener('offline', sync)
})
onBeforeUnmount(() => {
  window.removeEventListener('online', sync)
  window.removeEventListener('offline', sync)
  clearTimeout(backTimer)
})

const needRefresh = computed(() => !!$pwa?.needRefresh)
const updating = ref(false)
async function update() {
  updating.value = true
  await $pwa?.updateServiceWorker(true)
}
</script>

<template>
  <div class="contents">
    <!-- in-flow strip under the top bar: nothing jumps, nothing is covered -->
    <Transition
      enter-active-class="transition-[opacity,transform] duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      leave-active-class="transition-opacity duration-150"
      leave-to-class="opacity-0"
    >
      <div
        v-if="!online || showBackOnline"
        role="status"
        aria-live="polite"
        class="flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-600 text-center pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))]"
        :class="online ? 'bg-teal-100 text-teal-700' : 'bg-sand-100 text-ink-2'"
      >
        <i :class="online ? 'i-lucide-wifi' : 'i-lucide-wifi-off'" class="text-[15px] shrink-0" aria-hidden="true" />
        <span class="text-balance">{{ online ? $t('pwa.backOnline') : $t('pwa.offline') }}</span>
      </div>
    </Transition>

    <Transition
      enter-active-class="anim-toast"
      leave-active-class="transition-[opacity,transform] duration-180 ease-in"
      leave-to-class="opacity-0 translate-y-3"
    >
      <div
        v-if="needRefresh"
        role="alertdialog"
        aria-labelledby="pwa-update-title"
        aria-describedby="pwa-update-body"
        class="fixed z-[85] left-1/2 -translate-x-1/2 w-[min(420px,calc(100%-24px))] bottom-[calc(12px+env(safe-area-inset-bottom))]
               bg-ink text-white rounded-card p-[14px_14px_14px_16px] shadow-[0_18px_40px_-20px_rgba(16,38,43,.6)]
               flex items-center gap-3"
      >
        <i class="i-lucide-sparkles text-[18px] text-teal-soft shrink-0" aria-hidden="true" />
        <div class="flex-1 min-w-0">
          <div id="pwa-update-title" class="text-[14px] font-700 leading-snug">{{ $t('pwa.updateTitle') }}</div>
          <div id="pwa-update-body" class="text-[12.5px] text-white/75 leading-snug">{{ $t('pwa.updateBody') }}</div>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            class="pwa-btn min-h-11 px-3 rounded-pill text-[13px] font-600 text-white/80 active:bg-white/10"
            @click="$pwa?.cancelPrompt()"
          >
            {{ $t('pwa.later') }}
          </button>
          <button
            type="button"
            class="pwa-btn min-h-11 px-4 rounded-pill text-[13px] font-700 bg-white text-ink active:scale-[.97] disabled:opacity-60"
            :disabled="updating"
            @click="update"
          >
            {{ $t('pwa.updateNow') }}
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.pwa-btn {
  transition: transform 120ms ease-out, background-color 120ms;
}
</style>
