<script setup lang="ts">
import type { LengthGroup } from '~/utils/route-book'
import { lengthGroup, setBookOpening } from '~/utils/route-book'

/**
 * Rute Kelana, the guidebook shelf: every route is a book on a shelf, the one
 * in the middle shows its cover, what's inside it, and where it goes on the
 * map. Opening a book flies its cover into the book's own page.
 */
definePageMeta({ public: true })
const { t, locale } = useI18n()
useHead({ title: () => t('nav.templates') + ' · Kelana' })
const localePath = useLocalePath()
const nuxtApp = useNuxtApp()
const { rp } = useMoney()

const { templates } = useTemplatesList()
// the book number is its place in the whole list, so it doesn't change with the filter
const all = computed(() => templates.value.map((route, n) => ({ route, n })))

const LENGTHS: LengthGroup[] = ['all', 'short', 'mid', 'long']
const len = ref<LengthGroup>('all')
const books = computed(() => (len.value === 'all' ? all.value : all.value.filter((b) => lengthGroup(b.route) === len.value)))

// the shelf remembers the book you had out when you come back from it
const keep = useState<string | null>('rute-shelf-book', () => null)
// which book is out: kept as an id so it survives the filter and the data
// arriving (the server renders before any watcher runs); the middle one by default
const picked = ref<string | null>(keep.value)
const active = computed({
  get: () => {
    const i = books.value.findIndex((b) => b.route.id === picked.value)
    return i >= 0 ? i : Math.max(0, Math.floor((books.value.length - 1) / 2))
  },
  set: (i: number) => { picked.value = books.value[i]?.route.id ?? null },
})
const cur = computed(() => books.value[active.value])
watch(cur, (b) => { if (b) keep.value = b.route.id })

function pickOnMap(id: string) {
  if (!books.value.some((b) => b.route.id === id)) len.value = 'all'
  picked.value = id
}

const dayTitle = (title: string, i: number) => (title && title !== 'Belum diberi nama' ? title : t('app.route.dayFallback', { n: i + 1 }))

/**
 * Open the book: where the browser can, the cover on the shelf becomes the
 * cover on the book's page (a view transition), and that page then swings it
 * open. Everywhere else it is a plain navigation.
 */
function open(i: number, cover?: HTMLElement | null) {
  const b = books.value[i]
  if (!b) return
  const to = localePath(`/rute/${routeSlug(b.route)}`)
  const doc = document as Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void> } }
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!doc.startViewTransition || !cover || still) return navigateTo(to)
  cover.style.viewTransitionName = 'route-book'
  const shown = new Promise<void>((res) => {
    nuxtApp.hooks.hookOnce('page:finish', () => res())
    setTimeout(res, 1500)
  })
  const vt = doc.startViewTransition(async () => {
    cover.style.viewTransitionName = ''
    await navigateTo(to)
    await shown
    await nextTick()
  })
  setBookOpening(vt.finished.catch(() => {}))
}
// the button under the shelf opens the book in the middle, cover and all
function openActive() {
  open(active.value, document.querySelector<HTMLElement>('.book.on .cv'))
}
</script>

<template>
  <div class="flex-1 w-full max-w-[1280px] mx-auto p-[30px_20px_72px] md:p-[30px_32px_80px] flex flex-col anim-rise">
    <header class="app-sky flex justify-between items-end gap-4 flex-wrap pb-2">
      <div>
        <h1 class="font-display text-[32px] sm:text-[40px] font-700 tracking-[-.02em] leading-[1.1]">{{ $t('app.templates.pageTitle') }}</h1>
        <p class="text-[16px] text-ink-2 mt-[5px] max-w-[58ch]">{{ $t('app.templates.shelfSub') }}</p>
      </div>
      <div role="group" :aria-label="$t('app.templates.lenFilter')" class="flex gap-2 text-[14px] font-600 flex-wrap">
        <button
          v-for="l in LENGTHS"
          :key="l"
          type="button"
          class="min-h-11"
          :class="len === l ? 'chip-active' : 'chip-idle'"
          :aria-pressed="len === l"
          @click="len = l"
        >{{ $t('app.templates.len.' + l) }}</button>
      </div>
    </header>

    <div v-if="!templates.length" class="text-muted text-[14px] py-16 text-center">{{ $t('app.templates.empty') }}</div>
    <template v-else>
      <ClientOnly>
        <RouteShelf v-model="active" :books="books" class="mt-8 md:mt-10" @open="open" />
        <template #fallback><div class="h-[376px] md:h-[530px]" /></template>
      </ClientOnly>

      <!-- the book in the middle: what's inside, and where it goes -->
      <section v-if="cur" class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] mt-10 md:mt-14 items-stretch" aria-live="polite">
        <Transition name="blurb" mode="out-in">
          <div :key="cur.route.id" class="blurb">
            <div class="text-[12px] font-800 uppercase tracking-[.12em] text-teal-700">
              {{ $t('app.templates.bookN', { n: String(cur.n + 1).padStart(2, '0') }) }} · {{ (cur.route.place || '').split(',')[0] }}
            </div>
            <h2 class="font-display text-[30px] md:text-[38px] font-700 leading-[1.05] tracking-[-.02em] mt-2">{{ cur.route.name }}</h2>
            <p v-if="cur.route.story?.intro" class="text-[16px] text-ink-2 leading-[1.6] mt-3 max-w-[56ch] line-clamp-4">{{ cur.route.story.intro }}</p>
            <ul class="flex flex-wrap gap-x-5 gap-y-1 mt-4 text-[14px] font-600 text-ink money">
              <li class="flex items-center gap-[6px]"><i class="i-lucide-calendar-days text-teal-700" aria-hidden="true" />{{ routeLength(cur.route, locale) }}</li>
              <li class="flex items-center gap-[6px]"><i class="i-lucide-wallet text-teal-700" aria-hidden="true" />{{ $t('app.templates.perPerson', { price: rp(routePerPerson(cur.route)) }) }}</li>
              <li v-if="cur.route.story?.bestTime" class="flex items-center gap-[6px]"><i class="i-lucide-sun text-teal-700" aria-hidden="true" />{{ $t('app.route.bestTime', { v: cur.route.story.bestTime }) }}</li>
            </ul>

            <h3 class="text-[12px] font-800 uppercase tracking-[.12em] text-muted mt-6">{{ $t('app.route.contents') }}</h3>
            <ol class="toc mt-2">
              <li v-for="(d, di) in cur.route.days" :key="di">
                <span class="toc-n">{{ di + 1 }}</span>
                <span class="toc-t">{{ dayTitle(d.title, di) }}</span>
                <span class="toc-dots" aria-hidden="true" />
                <span class="toc-c">{{ $t('app.route.actCount', { n: d.acts.length }, d.acts.length) }}</span>
              </li>
            </ol>

            <div class="flex items-center gap-3 mt-6 flex-wrap">
              <CoreButton variant="primary" class="active:scale-[.98]" @click="openActive">
                <i class="i-lucide-book-open text-[16px]" aria-hidden="true" /> {{ $t('app.templates.open') }}
              </CoreButton>
              <span class="text-[14px] text-muted">{{ $t('app.templates.openHint') }}</span>
            </div>
          </div>
        </Transition>
        <RouteShelfMap :books="all" :active-id="cur.route.id" class="min-h-[320px] lg:min-h-[420px]" @pick="pickOnMap" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.blurb { background: #fff; border-radius: 22px; padding: 26px 24px; box-shadow: 0 24px 40px -30px rgba(16, 38, 43, .6), inset 0 0 0 1px rgba(16, 38, 43, .06); }
@media (min-width: 768px) { .blurb { padding: 34px 36px; } }
.toc { display: grid; gap: 2px; }
.toc li { display: grid; grid-template-columns: 26px auto minmax(12px, 1fr) auto; align-items: baseline; gap: 8px; padding: 6px 0; font-size: 15px; }
.toc-n { font-weight: 800; color: #B8521F; font-variant-numeric: tabular-nums; }
.toc-t { font-weight: 600; color: #10262B; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 34ch; }
.toc-dots { border-bottom: 2px dotted rgba(16, 38, 43, .2); translate: 0 -4px; }
.toc-c { font-size: 13px; color: #5E6E71; font-variant-numeric: tabular-nums; }
.blurb-enter-active { transition: opacity .3s, transform .45s cubic-bezier(.2, .8, .2, 1); }
.blurb-leave-active { transition: opacity .15s; }
.blurb-enter-from { opacity: 0; transform: translateY(12px); }
.blurb-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .blurb-enter-active, .blurb-leave-active { transition: none; } }
</style>
