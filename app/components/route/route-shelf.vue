<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { bookLook, bookNo } from '~/utils/route-book'

/**
 * Rute Kelana on a bookshelf. Every route stands as a 3D book with its spine
 * out: a numbered cap, the title running up the spine, the place at the foot,
 * and a thickness that grows with the number of days. The chosen book turns
 * to show its cover in the middle of the shelf and the others slide aside.
 *
 * Pick a spine (or use the arrows, the arrow keys, or swipe) to bring it to
 * the middle; the book in the middle opens on click or Enter.
 */
const props = defineProps<{ books: { route: Trip, n: number }[] }>()
const active = defineModel<number>({ default: 0 })
const emit = defineEmits<{ open: [index: number, cover: HTMLElement | null] }>()
const { t } = useI18n()

const stage = ref<HTMLElement>()
const w = ref(0)
const phone = computed(() => w.value > 0 && w.value < 640)
const H = computed(() => (phone.value ? 250 : 380))
const C = computed(() => (phone.value ? 172 : 266))
const GAP = 4
const spine = (r: Trip) => Math.round(phone.value ? 22 + r.days.length * 3.4 : 42 + r.days.length * 6.5)

// where each book stands: the one in the middle takes a cover's width with
// some air either side, and the whole row slides so that cover sits centred
const layout = computed(() => {
  const air = phone.value ? 22 : 36
  let x = 0
  let mid = 0
  const xs = props.books.map((b, i) => {
    const s = spine(b.route)
    if (i === active.value) {
      const at = x + air
      mid = at + C.value / 2
      x = at + C.value + air
      return at - s // the book turns on its spine's right edge, so the cover lands at `at`
    }
    const at = x
    x += s + GAP
    return at
  })
  const shift = w.value / 2 - mid
  return xs.map((v) => v + shift)
})

const hover = ref(-1)
function bookStyle(i: number) {
  const b = props.books[i]!
  const look = bookLook(b.n)
  const on = i === active.value
  const lift = on ? -8 : hover.value === i ? -16 : 0
  return {
    width: spine(b.route) + 'px',
    height: H.value + 'px',
    '--c': C.value + 'px',
    '--bg': look.bg, '--fg': look.fg, '--cap': look.cap, '--cap-fg': look.capFg,
    transform: `translate3d(${layout.value[i]}px, ${lift}px, ${on ? 40 : 0}px) rotateY(${on ? -74 : 0}deg)`,
    zIndex: on ? 5 : 1,
  }
}

const btns = ref<HTMLElement[]>([])
const covers = ref<HTMLElement[]>([])
function go(i: number, focus = false) {
  if (!props.books.length) return
  active.value = Math.max(0, Math.min(props.books.length - 1, i))
  if (focus) nextTick(() => btns.value[active.value]?.focus({ preventScroll: true }))
}
function pick(i: number) {
  if (i === active.value) emit('open', i, covers.value[i] || null)
  else go(i)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowRight') { e.preventDefault(); go(active.value + 1, true) }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); go(active.value - 1, true) }
  else if (e.key === 'Home') { e.preventDefault(); go(0, true) }
  else if (e.key === 'End') { e.preventDefault(); go(props.books.length - 1, true) }
}

// swipe on phones
let sx = 0
let sy = 0
function touchStart(e: TouchEvent) { sx = e.touches[0]!.clientX; sy = e.touches[0]!.clientY }
function touchEnd(e: TouchEvent) {
  const dx = e.changedTouches[0]!.clientX - sx
  const dy = e.changedTouches[0]!.clientY - sy
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(active.value + (dx < 0 ? 1 : -1))
}

let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(([e]) => { w.value = e!.contentRect.width })
  if (stage.value) ro.observe(stage.value)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div class="shelf" :style="{ '--h': H + 'px' }">
    <div
      ref="stage"
      class="shelf-stage"
      role="group"
      :aria-label="t('app.templates.shelfAria')"
      @keydown="onKey"
      @touchstart.passive="touchStart"
      @touchend.passive="touchEnd"
    >
      <div v-if="w" class="shelf-row">
        <button
          v-for="(b, i) in books"
          :key="b.route.id"
          ref="btns"
          type="button"
          class="book"
          :class="{ on: i === active }"
          :style="bookStyle(i)"
          :tabindex="i === active ? 0 : -1"
          :aria-current="i === active ? 'true' : undefined"
          :aria-label="i === active ? t('app.templates.openBook', { name: b.route.name }) : b.route.name"
          @click="pick(i)"
          @mouseenter="hover = i"
          @mouseleave="hover = -1"
        >
          <!-- spine -->
          <span class="face sp" aria-hidden="true">
            <span class="sp-cap">{{ bookNo(b.n) }}</span>
            <span class="sp-title">{{ b.route.name }}</span>
            <span class="sp-foot">{{ (b.route.place || '').split(',')[0] }}</span>
          </span>
          <!-- front cover, on the right side while the spine faces out -->
          <span :ref="(el) => { if (el) covers[i] = el as HTMLElement }" class="face cv" aria-hidden="true">
            <RouteBookCover :route="b.route" :n="b.n" :px="i === active ? 500 : 330" />
          </span>
          <span class="face bc" aria-hidden="true" />
          <span class="face tp" aria-hidden="true" />
        </button>
      </div>
    </div>
    <div class="shelf-plank" aria-hidden="true" />

    <div class="flex items-center justify-center gap-4 mt-6">
      <button type="button" class="shelf-arrow" :disabled="active <= 0" :aria-label="t('app.templates.prev')" @click="go(active - 1)">
        <i class="i-lucide-arrow-left text-[18px]" aria-hidden="true" />
      </button>
      <span class="text-[14px] font-700 tabular-nums text-ink-2 min-w-[64px] text-center" aria-live="polite">
        {{ books.length ? `${active + 1} / ${books.length}` : '0' }}
      </span>
      <button type="button" class="shelf-arrow" :disabled="active >= books.length - 1" :aria-label="t('app.templates.next')" @click="go(active + 1)">
        <i class="i-lucide-arrow-right text-[18px]" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.shelf { position: relative; width: 100vw; margin-left: calc(50% - 50vw); }
.shelf-stage { position: relative; height: calc(var(--h) + 60px); overflow: hidden; perspective: 2000px; perspective-origin: 50% 12%; touch-action: pan-y; }
.shelf-row { position: absolute; inset: 0; transform-style: preserve-3d; }
.book {
  position: absolute; left: 0; bottom: 0; padding: 0; border: 0; background: none; cursor: pointer;
  transform-style: preserve-3d; transform-origin: 100% 50% 0;
  transition: transform .6s cubic-bezier(.2, .8, .2, 1);
  outline: none;
}
.face { position: absolute; top: 0; height: 100%; backface-visibility: hidden; }
.sp {
  inset: 0; width: 100%; display: flex; flex-direction: column; align-items: center; overflow: hidden;
  background: var(--bg); color: var(--fg); border-radius: 3px 3px 2px 2px;
  box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .08);
}
/* the rounded spine catching the light */
.sp::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, rgba(0, 0, 0, .22), rgba(255, 255, 255, .14) 30%, rgba(255, 255, 255, .04) 60%, rgba(0, 0, 0, .2)); pointer-events: none; }
.sp-cap { width: 100%; padding: 9px 0 7px; background: var(--cap); color: var(--cap-fg); font-size: 11px; font-weight: 800; text-align: center; font-variant-numeric: tabular-nums; }
.sp-title {
  flex: 1; min-height: 0; writing-mode: vertical-rl; rotate: 180deg; padding: 14px 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-weight: 700; font-size: 17px; letter-spacing: -.01em;
}
.sp-foot { writing-mode: vertical-rl; rotate: 180deg; padding: 0 0 12px; max-height: 34%; overflow: hidden; white-space: nowrap; font-size: 9px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; opacity: .78; }
.cv { left: 100%; width: var(--c); transform-origin: 0 50%; transform: rotateY(90deg); box-shadow: 0 30px 40px -24px rgba(16, 38, 43, .7); }
.bc { right: 100%; width: var(--c); transform-origin: 100% 50%; transform: rotateY(-90deg); background: var(--bg); filter: brightness(.82); }
/* the top edge: the boards with the page block between */
.tp { left: 0; width: 100%; height: var(--c); transform-origin: 50% 0; transform: rotateX(-90deg); background: linear-gradient(90deg, var(--bg) 0 3px, #F4EBDD 3px calc(100% - 3px), var(--bg) calc(100% - 3px)); }
.book:not(.on):hover .sp, .book:focus-visible .sp { box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .08), 0 0 0 3px #fff, 0 0 0 6px #0E6E76; }
.book.on:focus-visible .cv { outline: 3px solid #0E6E76; outline-offset: 4px; }
.shelf-plank {
  position: relative; height: 20px; margin-top: -2px;
  background: linear-gradient(180deg, #E7C9A2 0, #D6AE7E 35%, #B98A5E 100%);
  box-shadow: 0 1px 0 rgba(255, 255, 255, .5) inset, 0 24px 30px -18px rgba(70, 40, 10, .55);
}
.shelf-plank::before { content: ''; position: absolute; left: 0; right: 0; top: -14px; height: 14px; background: linear-gradient(0deg, rgba(70, 40, 10, .18), transparent); pointer-events: none; }
.shelf-arrow { width: 44px; height: 44px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: #fff; color: #10262B; box-shadow: 0 8px 18px -10px rgba(16, 38, 43, .5), inset 0 0 0 1px rgba(16, 38, 43, .1); transition: background .2s, opacity .2s; }
.shelf-arrow:hover:not(:disabled) { background: #F6C453; }
.shelf-arrow:disabled { opacity: .35; cursor: default; }
@media (max-width: 639px) {
  .shelf-stage { height: calc(var(--h) + 36px); }
  .sp-cap { font-size: 10px; padding: 7px 0 5px; }
  .sp-title { font-size: 12.5px; padding: 10px 0; }
  .sp-foot { display: none; }
}
@media (prefers-reduced-motion: reduce) { .book { transition: none; } }
</style>
