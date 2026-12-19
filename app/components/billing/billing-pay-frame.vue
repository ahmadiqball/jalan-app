<script setup lang="ts">
/** DOKU's payment page over the order page (tablets and up). See utils/pay-frame. */
const props = defineProps<{ url: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

const src = computed(() => framedUrl(props.url))
const frame = ref<HTMLIFrameElement | null>(null)

function onMessage(e: MessageEvent) {
  if (isDokuClose(e)) emit('close')
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => {
  window.addEventListener('message', onMessage)
  window.addEventListener('keydown', onKey)
  document.documentElement.style.overflow = 'hidden'
  frame.value?.focus()
})
onBeforeUnmount(() => {
  window.removeEventListener('message', onMessage)
  window.removeEventListener('keydown', onKey)
  document.documentElement.style.overflow = ''
})
</script>

<template>
  <Teleport to="body">
    <div class="payf" role="dialog" aria-modal="true" :aria-label="t('billing.checkout.frameTitle')">
      <button type="button" class="payf-x" @click="emit('close')"><i class="i-lucide-x text-[16px]" aria-hidden="true" />{{ t('billing.checkout.frameClose') }}</button>
      <iframe ref="frame" :src="src" :title="t('billing.checkout.frameTitle')" allow="payment" class="payf-frame" />
    </div>
  </Teleport>
</template>

<style scoped>
.payf { position: fixed; inset: 0; z-index: 90; display: grid; grid-template-rows: auto minmax(0, 1fr); justify-items: center; gap: 10px; padding: 18px 16px 24px; background: rgba(16, 38, 43, .45); animation: payf-in .2s ease-out; }
.payf-x { width: min(500px, 100%); display: inline-flex; align-items: center; justify-content: flex-end; gap: 6px; color: #fff; font-size: 14px; font-weight: 700; }
.payf-x:hover { text-decoration: underline; }
.payf-x:focus-visible { outline: 2px solid #fff; outline-offset: 3px; border-radius: 6px; }
.payf-frame { width: min(500px, 100%); height: min(860px, 100%); border: 0; border-radius: 14px; background: #fff; box-shadow: 0 30px 60px -20px rgba(16, 38, 43, .6); }
@keyframes payf-in { from { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .payf { animation: none; } }
</style>
