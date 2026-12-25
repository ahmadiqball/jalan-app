<script setup lang="ts">
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import type { Provider, ProviderItem } from '#shared/utils/providers'
import { formatWa } from '#shared/utils/providers'

/** A pricelist or poster at full screen. Tap the picture (or pinch) to read the small print; WhatsApp stays in reach. */
defineProps<{ provider: Provider; item: ProviderItem; alt: string; chat: string }>()
const open = defineModel<boolean>('open', { required: true })
const big = ref(false)
const pane = ref<HTMLElement | null>(null)
watch(open, () => { big.value = false })

/** zoom into the spot that was tapped */
async function toggle(e: MouseEvent) {
  const el = pane.value
  const img = (e.currentTarget as HTMLElement).getBoundingClientRect()
  // a keyboard press has no position: zoom to the top of the picture
  const fx = e.detail ? (e.clientX - img.left) / img.width : 0.5
  const fy = e.detail ? (e.clientY - img.top) / img.height : 0
  big.value = !big.value
  await nextTick()
  if (el && big.value) el.scrollTo({ left: fx * el.scrollWidth - el.clientWidth / 2, top: fy * el.scrollHeight - el.clientHeight / 2 })
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-[80] bg-[#0B1A1E]" />
      <DialogContent class="pv" :aria-describedby="undefined">
        <header class="pv-top">
          <CoreAvatar :name="provider.name" :photo="provider.photo" :size="42" aria-hidden="true" />
          <div class="min-w-0 flex-1">
            <DialogTitle class="pv-name">{{ provider.name }}</DialogTitle>
            <p v-if="item.name" class="text-[13px] text-white/80 truncate">{{ item.name }}</p>
          </div>
          <DialogClose class="pv-x" :aria-label="$t('app.kurasi.sewa.close')"><i class="i-lucide-x text-[20px]" aria-hidden="true" /></DialogClose>
        </header>
        <div ref="pane" class="pv-pane">
          <button type="button" class="pv-img" :class="{ big }" :aria-label="$t(big ? 'app.kurasi.sewa.zoomOut' : 'app.kurasi.sewa.zoomIn')" @click="toggle">
            <img :src="item.image" :alt="alt">
          </button>
        </div>
        <footer class="pv-foot">
          <a :href="chat" target="_blank" rel="noopener" class="pv-wa"><i class="i-lucide-message-circle text-[17px]" aria-hidden="true" /> {{ $t('app.kurasi.sewa.wa', { number: formatWa(provider.whatsapp) }) }}</a>
        </footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.pv { position: fixed; inset: 0; z-index: 81; display: flex; flex-direction: column; outline: none; color: #fff; padding-top: env(safe-area-inset-top); }
.pv-top { display: flex; align-items: center; gap: 12px; padding: 12px 16px; }
.pv-name { font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 18px; font-weight: 700; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pv-x { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border-radius: 999px; background: rgba(255, 255, 255, .14); color: #fff; }
.pv-x:hover { background: rgba(255, 255, 255, .24); }
.pv-pane { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; touch-action: pan-x pan-y pinch-zoom; }
.pv-img { display: block; width: 100%; height: 100%; padding: 0 12px; cursor: zoom-in; }
.pv-img img { width: 100%; height: 100%; object-fit: contain; }
.pv-img.big { width: max(200%, 860px); height: auto; padding: 0; cursor: zoom-out; }
.pv-img.big img { height: auto; }
.pv-foot { display: flex; justify-content: center; padding: 12px 16px calc(14px + env(safe-area-inset-bottom)); }
.pv-wa { display: flex; align-items: center; justify-content: center; gap: 8px; width: min(420px, 100%); min-height: 48px; border-radius: 999px; background: #fff; color: #0A4F55; font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.pv-wa:hover { background: #DEEEEC; color: #0A4F55; }
.pv-x:focus-visible, .pv-wa:focus-visible { outline: 3px solid #F6C453; outline-offset: 3px; }
.pv-img:focus-visible { outline: 3px solid #F6C453; outline-offset: -3px; }
</style>
