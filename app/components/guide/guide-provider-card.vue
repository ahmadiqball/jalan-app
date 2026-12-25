<script setup lang="ts">
import type { Provider, ProviderItem } from '#shared/utils/providers'
import { formatWa, waLink } from '#shared/utils/providers'

/**
 * One rental or open trip organizer: who they are, their own pricelist or
 * poster, and one button to chat. Several packages share the card: name buttons
 * (or a swipe) switch the picture, and WhatsApp opens naming the one on screen.
 */
const props = defineProps<{ provider: Provider }>()
const { t, locale } = useI18n()

const trip = computed(() => props.provider.kind === 'open_trip')
const items = computed(() => props.provider.items)
const many = computed(() => items.value.length > 1)
const index = ref(0)
watch(items, () => { index.value = 0 })
const current = computed<ProviderItem>(() => items.value[index.value] ?? items.value[0]!)
const labelOf = (it: ProviderItem, i: number) => it.name || t('app.kurasi.sewa.imageN', { i: i + 1 })

// fixed time zone: the server and the browser must print the same day
const date = computed(() => {
  const d = new Date(props.provider.uploadedAt || '')
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(locale.value === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }).format(d)
})
const when = computed(() => {
  if (!date.value) return ''
  return trip.value ? t('app.kurasi.sewa.packages', { n: items.value.length, date: date.value }, items.value.length) : t('app.kurasi.sewa.uploaded', { date: date.value })
})
const alt = (it: ProviderItem) => (trip.value ? t('app.kurasi.sewa.posterAlt', { item: it.name, name: props.provider.name }) : t('app.kurasi.sewa.pricelistAlt', { name: props.provider.name }) + (it.name ? `, ${it.name}` : ''))
const chat = computed(() => waLink(props.provider.whatsapp, trip.value
  ? t('app.kurasi.sewa.waTrip', { name: props.provider.name, item: current.value.name })
  : t('app.kurasi.sewa.waRental', { name: props.provider.name })))

/* the pictures are a swipe row; the buttons scroll it */
const track = ref<HTMLElement | null>(null)
let goingTo: number | null = null
function pick(i: number) {
  index.value = i
  const el = track.value
  if (!el) return
  goingTo = i
  el.scrollTo({ left: i * el.clientWidth, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
function onScroll() {
  const el = track.value
  if (!el || !el.clientWidth) return
  const at = Math.round(el.scrollLeft / el.clientWidth)
  // while a button scrolls past other pictures, their buttons don't light up
  if (goingTo != null) { if (at === goingTo) goingTo = null; return }
  index.value = Math.min(Math.max(at, 0), items.value.length - 1)
}

const zoomed = ref(false)
</script>

<template>
  <article class="pcard">
    <div class="pcard-who">
      <CoreAvatar :name="provider.name" :photo="provider.photo" :size="52" class="pcard-av" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <h3 class="pcard-name">{{ provider.name }}</h3>
        <p v-if="when" class="text-[13px] text-muted mt-[3px]">{{ when }}</p>
      </div>
    </div>

    <div v-if="many" class="pcard-picks">
      <button
        v-for="(it, i) in items"
        :key="it.id"
        type="button"
        class="pcard-pick"
        :aria-pressed="i === index"
        :aria-label="$t(trip ? 'app.kurasi.sewa.packagePick' : 'app.kurasi.sewa.imagePick', { name: labelOf(it, i) })"
        @click="pick(i)"
      >{{ labelOf(it, i) }}</button>
    </div>
    <p v-else-if="current.name" class="pcard-one">{{ current.name }}</p>

    <div ref="track" class="pcard-track" :class="{ many }" @scroll.passive="onScroll" @pointerdown="goingTo = null">
      <div v-for="it in items" :key="it.id" class="pcard-shot">
        <img :src="it.image" :alt="alt(it)" loading="lazy" decoding="async">
      </div>
    </div>

    <div class="pcard-foot">
      <div class="flex items-center justify-between gap-2 text-[13px] text-muted">
        <span v-if="many" aria-live="polite">{{ $t(trip ? 'app.kurasi.sewa.packageOf' : 'app.kurasi.sewa.imageOf', { i: index + 1, n: items.length }) }}</span>
        <button type="button" class="pcard-zoom" :aria-label="$t('app.kurasi.sewa.zoomAria', { what: alt(current) })" @click="zoomed = true">{{ $t('app.kurasi.sewa.zoom') }}</button>
      </div>
      <a :href="chat" target="_blank" rel="noopener" class="pcard-wa" :aria-label="$t('app.kurasi.sewa.waAria', { name: provider.name, number: formatWa(provider.whatsapp) })">
        <i class="i-lucide-message-circle text-[17px]" aria-hidden="true" /> {{ $t('app.kurasi.sewa.wa', { number: formatWa(provider.whatsapp) }) }}
      </a>
    </div>

    <GuideProviderViewer v-model:open="zoomed" :provider="provider" :item="current" :alt="alt(current)" :chat="chat" />
  </article>
</template>

<style scoped>
.pcard { display: flex; flex-direction: column; gap: 13px; min-width: 0; padding: 14px 12px 16px; background: #fff; border-radius: 16px; box-shadow: 0 16px 28px -24px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .08); }
.pcard-who { display: flex; align-items: center; gap: 12px; padding: 0 4px; }
.pcard-av { border: 2px solid #fff; box-shadow: 0 0 0 1.5px #D8D0BB; }
.pcard-name { font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 19px; font-weight: 700; line-height: 1.2; letter-spacing: -.01em; color: #10262B; overflow-wrap: anywhere; }
.pcard-picks { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 4px; }
.pcard-pick { min-height: 44px; max-width: 100%; padding: 0 13px; border-radius: 999px; font-size: 13px; font-weight: 700; color: #33474C; background: #fff; border: 1.5px solid #DAD9D0; transition: border-color .15s, background .15s; }
.pcard-pick:hover { border-color: #0E6E76; }
.pcard-pick[aria-pressed='true'] { background: #10262B; border-color: #10262B; color: #fff; }
.pcard-one { display: flex; align-items: center; min-height: 44px; padding: 0 4px; font-size: 15px; font-weight: 700; color: #10262B; }
.pcard-track { display: flex; overflow: hidden; border-radius: 8px; box-shadow: 0 0 0 1px rgba(16, 38, 43, .1); background: #F5F1E6; }
.pcard-track.many { overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior-x: contain; }
.pcard-track.many::-webkit-scrollbar { display: none; }
.pcard-shot { flex: 0 0 100%; min-width: 0; aspect-ratio: 4 / 5; scroll-snap-align: start; scroll-snap-stop: always; }
/* the whole picture, never cropped: a cut-off pricelist is useless */
.pcard-shot img { display: block; width: 100%; height: 100%; object-fit: contain; }
.pcard-foot { display: flex; flex-direction: column; gap: 6px; margin-top: auto; padding: 0 4px; }
.pcard-zoom { min-height: 44px; margin-left: auto; font-size: 14px; font-weight: 700; color: #0A4F55; text-decoration: underline; text-underline-offset: 3px; }
.pcard-zoom:hover { color: #10262B; }
.pcard-wa { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; padding: 0 14px; border-radius: 999px; background: #0E6E76; color: #fff; font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; transition: background .15s; }
.pcard-wa:hover { background: #0A4F55; color: #fff; }
.pcard-pick:focus-visible, .pcard-zoom:focus-visible, .pcard-wa:focus-visible { outline: 3px solid #0E6E76; outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { .pcard-pick, .pcard-wa { transition: none; } }
</style>
