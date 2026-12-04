<script setup lang="ts">
import type { BillingPeriod } from '#shared/utils/plans'
import { vPop } from '~/utils/v-pop'

definePageMeta({ layout: 'blank', public: true })
const { t, locale } = useI18n()
useHead({ title: () => t('landing.metaTitle') })
const session = useSessionStore()
const localePath = useLocalePath()
const appHref = computed(() => localePath(session.authed ? '/beranda' : '/masuk'))
const { busy, start } = useCheckout()

// public guides for the guides feature (cards hidden when none published)
const { data: guidesData } = await useFetch('/api/guides', { key: 'landing-guides' })
const guides = computed(() => (guidesData.value || []).slice(0, 4))

const anchors = [
  { href: '#rute', label: 'landing.nav.routes' },
  { href: '#fitur', label: 'landing.nav.features' },
  { href: '#dalam', label: 'landing.nav.inside' },
  { href: '#cerita', label: 'landing.nav.stories' },
  { href: '#harga', label: 'landing.nav.pricing' },
]
// published Rute Kelana routes, so admins control what's pinned on the map
const { templates } = useTemplatesList()
const routes = computed(() => templates.value.slice(0, 12))
// hero: scroll drives the globe; the counters follow the route as it draws
const hero = ref<HTMLElement>()
const heroP = ref(0)
const trip = ref({ km: 0, days: 0, islands: 0 })
function onGlobe(t: number) {
  if (t <= 0) { trip.value = { km: 0, days: 0, islands: 0 }; return }
  const a = journeyAt(t)
  trip.value = { km: a.km, days: a.days, islands: a.islands }
}
function onHeroScroll() {
  const el = hero.value
  if (!el) return
  // from the top of the page, so the sticky header above the hero doesn't eat the last stretch
  const top = el.getBoundingClientRect().top + window.scrollY
  const span = top + el.offsetHeight - window.innerHeight
  heroP.value = Math.max(0, Math.min(1, window.scrollY / Math.max(1, span)))
}
// the intro clears out while the globe flies in
const introOut = computed(() => Math.min(1, heroP.value / 0.22))
const title1 = computed(() => t('landing.hero.title1').split(' '))
const title2 = computed(() => t('landing.hero.title2').split(' '))
const rail = [
  { label: 'tabs.days', href: '#hari', desc: 'landing.rail.days', icon: 'i-lucide-calendar-days' },
  { label: 'tabs.budget', href: '#anggaran', desc: 'landing.rail.budget', icon: 'i-lucide-wallet' },
  { label: 'tabs.expenses', href: '#pengeluaran', desc: 'landing.rail.expenses', icon: 'i-lucide-receipt' },
  { label: 'tabs.packing', href: '#barang', desc: 'landing.rail.packing', icon: 'i-lucide-backpack' },
  { label: 'tabs.outfit', href: '#outfit', desc: 'landing.rail.outfit', icon: 'i-lucide-shirt' },
  { label: 'landing.rail.sharingLabel', href: '#anggota', desc: 'landing.rail.sharing', icon: 'i-lucide-users' },
  { label: 'landing.guides.label', href: '#panduan', desc: 'landing.guides.desc', icon: 'i-lucide-compass' },
]
const budgetCats = [
  { k: 'cat1', color: '#0E6E76', v: '1,4jt' },
  { k: 'cat2', color: '#F0713A', v: '780rb' },
  { k: 'cat3', color: '#F6C453', v: '450rb' },
  { k: 'cat4', color: '#9ED3E6', v: '900rb' },
]
const expenseRows = [
  { k: 'row1', icon: 'i-lucide-car', v: '700rb' },
  { k: 'row2', icon: 'i-lucide-coffee', v: '48rb' },
  { k: 'row3', icon: 'i-lucide-square-parking', v: '20rb' },
]
const outfitRows = [
  { icon: 'i-lucide-shirt', k: 'top' },
  { icon: 'i-lucide-rectangle-vertical', k: 'bottom' },
  { icon: 'i-lucide-footprints', k: 'shoes' },
]
const members = [
  { ini: 'DP', name: 'Dimas Prayoga', k: 'm1' },
  { ini: 'AL', name: 'Ayu Larasati', k: 'm2' },
]
const stories = [
  { k: 's1', who: 'Dimas P.', ini: 'DP' },
  { k: 's2', who: 'Ayu L.', ini: 'AL' },
  { k: 's3', who: 'Sari H.', ini: 'SR' },
]

const period = ref<BillingPeriod>('1m')

// mobile menu
const menuOpen = ref(false)
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') menuOpen.value = false }

// "Intip dulu isinya": screens, photos and notes pinned on a map, in four columns
interface WallItem { r: number; pin: string; screen?: string; w?: number; h?: number; cap?: string; photo?: string; note?: string; label?: string; body?: string; money?: string }
const wallCols: WallItem[][] = [
  [
    { screen: '/img/screen-beranda.png', w: 782, h: 615, cap: 'landing.inside.cap1', r: -2, pin: '#F0713A' },
    { note: '#CFE7F0', label: 'landing.inside.note1', body: 'landing.inside.note1body', r: 1.6, pin: '#0E6E76' },
    { photo: '/img/photo-bromo.jpg', r: -1.8, pin: '#F6C453' },
  ],
  [
    { photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/f4/Pantai_Tanjung_Tinggi_Belitung_01.jpg/500px-Pantai_Tanjung_Tinggi_Belitung_01.jpg', r: 2.4, pin: '#F4A6A0' },
    { screen: '/img/screen-hari.png', w: 1254, h: 823, cap: 'landing.inside.cap2', r: -1.4, pin: '#F6C453' },
    { screen: '/img/screen-anggota.png', w: 1252, h: 756, cap: 'landing.inside.cap3', r: 2.2, pin: '#2F6B54' },
  ],
  [
    { screen: '/img/screen-anggaran.png', w: 779, h: 739, cap: 'landing.inside.cap4', r: 1.8, pin: '#0E6E76' },
    { note: '#F6C453', label: 'landing.inside.note2label', body: 'landing.inside.note2sub', money: 'Rp 685.000', r: -2.4, pin: '#F0713A' },
    { photo: '/img/photo-sumba.jpg', r: 1.4, pin: '#9ED3E6' },
  ],
  [
    { screen: '/img/screen-outfit.png', w: 1251, h: 760, cap: 'landing.inside.cap5', r: 2, pin: '#F4A6A0' },
    { screen: '/img/screen-ringkasan.png', w: 1254, h: 821, cap: 'landing.inside.cap6', r: -1.8, pin: '#F0713A' },
    { note: '#F8D9C8', label: 'landing.inside.note3label', body: 'landing.inside.note3body', r: 1.6, pin: '#2F6B54' },
  ],
]
// a route string through the pins: down one column, up the next
const wall = ref<HTMLElement>()
const wallPath = ref('')
const wallLen = ref(0)
const wallOn = ref(false)
function layWall() {
  const root = wall.value
  if (!root) return
  const box = root.getBoundingClientRect()
  const items = Array.from(root.querySelectorAll<HTMLElement>('[data-wall]')).map((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.left - box.left + r.width / 2, y: r.top - box.top + 4 }
  })
  if (items.length < 2) return
  // group into columns by x, then snake through them
  const cols: { x: number; y: number }[][] = []
  for (const p of [...items].sort((a, b) => a.x - b.x)) {
    const c = cols.find((k) => Math.abs(k[0]!.x - p.x) < 40)
    if (c) c.push(p); else cols.push([p])
  }
  const pts = cols.flatMap((c, i) => c.sort((a, b) => (i % 2 ? b.y - a.y : a.y - b.y)))
  let d = `M${pts[0]!.x},${pts[0]!.y}`
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!
    const mx = (a.x + b.x) / 2, sway = (i % 2 ? 1 : -1) * 60
    d += ` Q${mx + sway},${(a.y + b.y) / 2} ${b.x},${b.y}`
  }
  wallPath.value = d
  nextTick(() => {
    const path = root.querySelector<SVGPathElement>('.wall-route path')
    wallLen.value = path ? Math.ceil(path.getTotalLength()) : 0
  })
}
// luggage tags, each its own colour; text colours keep AA contrast
const TAGS = [
  { bg: '#0A4F55', fg: '#fff', r: -3 },
  { bg: '#fff', fg: '#10262B', r: 2 },
  { bg: '#B8521F', fg: '#fff', r: -1.5 },
  { bg: '#9ED3E6', fg: '#10262B', r: 3 },
  { bg: '#2F6B54', fg: '#fff', r: -2.5 },
  { bg: '#F4A6A0', fg: '#10262B', r: 1.5 },
  { bg: '#10262B', fg: '#fff', r: -2 },
]

let wallIo: IntersectionObserver | undefined
let wallRo: ResizeObserver | undefined
onMounted(() => {
  window.addEventListener('keydown', onKey)
  window.addEventListener('scroll', onHeroScroll, { passive: true })
  window.addEventListener('resize', onHeroScroll)
  onHeroScroll()
  if (wall.value) {
    wallRo = new ResizeObserver(() => layWall())
    wallRo.observe(wall.value)
    wallIo = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { wallOn.value = true; wallIo?.disconnect() } }, { threshold: 0.2 })
    wallIo.observe(wall.value)
  }
})
onBeforeUnmount(() => {
  wallIo?.disconnect()
  wallRo?.disconnect()
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', onHeroScroll)
  window.removeEventListener('resize', onHeroScroll)
})
</script>

<template>
  <div class="min-h-[100svh] overflow-x-clip">
    <!-- header -->
    <!-- floats as a pill over the page, so the hero sky runs to the top edge -->
    <header class="sticky top-0 z-[60] pt-[calc(var(--safe-t)+8px)] px-3 md:px-6 h-[calc(64px+var(--safe-t))] pointer-events-none">
      <div class="nav-pill pointer-events-auto max-w-[1200px] mx-auto pl-3.5 pr-1.5 md:pl-5 md:pr-2 h-12 flex gap-2 md:gap-5 items-center">
        <CoreLogo :size="28" :text-size="19" variant="ink" :weight="800" class="shrink-0" />
        <nav :aria-label="$t('landing.nav.menu')" class="flex-1 hidden md:flex gap-6 items-center justify-center text-[14px] font-500">
          <a v-for="a in anchors" :key="a.href" :href="a.href" class="text-ink-2 hover:text-ink transition-colors">{{ $t(a.label) }}</a>
          <NuxtLink :to="localePath('/kurasi')" class="text-ink-2 hover:text-ink transition-colors">{{ $t('landing.nav.guides') }}</NuxtLink>
        </nav>
        <div class="ml-auto md:ml-0 flex gap-1.5 sm:gap-3 items-center shrink-0">
          <LayoutLangSwitch />
          <NuxtLink :to="appHref" class="text-[14px] font-600 text-ink hover:text-teal-700 px-1 hidden sm:block transition-colors">{{ $t('landing.nav.signin') }}</NuxtLink>
          <NuxtLink :to="appHref" class="bg-primary hover:bg-primary-hover text-white hover:text-white rounded-btn h-9 sm:h-10 px-3.5 sm:px-5 inline-flex items-center text-[13px] sm:text-[14px] font-600 whitespace-nowrap transition-colors">{{ $t('landing.nav.tryFree') }}</NuxtLink>
          <button
            type="button"
            class="md:hidden w-10 h-10 rounded-full flex items-center justify-center text-ink hover:bg-sand-100 transition-colors"
            :aria-label="$t('landing.nav.menu')"
            :aria-expanded="menuOpen"
            aria-controls="landing-menu"
            @click="menuOpen = !menuOpen"
          >
            <i :class="menuOpen ? 'i-lucide-x' : 'i-lucide-menu'" class="text-[20px]" aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav v-show="menuOpen" id="landing-menu" :aria-label="$t('landing.nav.menu')" class="nav-menu pointer-events-auto md:hidden mt-2 px-4 py-2">
        <ul class="flex flex-col">
          <li v-for="a in anchors" :key="a.href">
            <a :href="a.href" class="flex items-center h-12 text-[16px] font-500 text-ink hover:text-teal-700" @click="menuOpen = false">{{ $t(a.label) }}</a>
          </li>
          <li><NuxtLink :to="localePath('/kurasi')" class="flex items-center h-12 text-[16px] font-500 text-ink hover:text-teal-700" @click="menuOpen = false">{{ $t('landing.nav.guides') }}</NuxtLink></li>
          <li class="border-t border-sand-line mt-2 pt-2"><NuxtLink :to="appHref" class="flex items-center h-12 text-[16px] font-600 text-ink hover:text-teal-700">{{ $t('landing.nav.signin') }}</NuxtLink></li>
        </ul>
      </nav>
    </header>

    <main>
      <!-- hero: scroll flies the globe to Indonesia and draws the sample trip -->
      <section ref="hero" class="hero" aria-labelledby="hero-title">
        <div class="hero-stick">
          <LandingScrollGlobe :progress="heroP" @at="onGlobe" />
          <LandingHeroSky :out="introOut" />
          <div class="hero-shade" aria-hidden="true" />
          <div class="hero-intro" :style="{ opacity: 1 - introOut, transform: `translateY(${-introOut * 60}px)`, pointerEvents: introOut > 0.6 ? 'none' : 'auto' }">
            <h1 id="hero-title" class="hero-title font-display">
              <span class="block"><span v-for="(w, i) in title1" :key="'a' + i" class="word-mask"><span class="word" :style="{ animationDelay: i * 70 + 'ms' }">{{ w }}</span></span></span>
              <span class="block text-teal-700"><span v-for="(w, i) in title2" :key="'b' + i" class="word-mask"><span class="word" :style="{ animationDelay: (title1.length + i) * 70 + 'ms' }">{{ w }}</span></span></span>
            </h1>
            <p class="text-[16px] md:text-[18px] leading-[1.6] text-ink-2 mt-5 max-w-[50ch] mx-auto">{{ $t('landing.hero.blurb') }}</p>
            <div class="flex gap-3 flex-wrap justify-center mt-8">
              <NuxtLink :to="appHref" class="bg-primary hover:bg-primary-hover text-white hover:text-white rounded-btn h-12 px-6 inline-flex items-center text-[16px] font-600 shadow-[0_18px_30px_-18px_rgba(16,38,43,.32)] transition-colors">{{ $t('landing.hero.tryFree') }}</NuxtLink>
              <a href="#rute" class="bg-white border border-sand-line hover:border-sand-line3 text-ink hover:text-ink rounded-btn h-12 px-6 inline-flex items-center gap-2 text-[16px] font-600 transition-colors"><i class="i-lucide-map text-[18px] text-teal-700" aria-hidden="true" />{{ $t('landing.hero.seeRoutes') }}</a>
            </div>
          </div>
          <div class="hero-hint" :style="{ opacity: heroP < 0.04 ? 1 : 0 }" aria-hidden="true"><span class="hint-line" />{{ $t('landing.hero.scroll') }}</div>
          <!-- the trip so far, once the route starts drawing -->
          <div class="hero-stats" :class="{ on: trip.days > 0 }" aria-live="off">
            <div class="text-[12px] text-muted">{{ $t('landing.journey.sample') }}</div>
            <dl class="flex gap-6 mt-1 tabular-nums">
              <div class="flex flex-col-reverse"><dt class="text-[14px] text-ink-2">{{ $t('landing.journey.km') }}</dt><dd class="font-display text-[28px] md:text-[32px] font-600 leading-none">{{ trip.km.toLocaleString('id-ID') }}</dd></div>
              <div class="flex flex-col-reverse"><dt class="text-[14px] text-ink-2">{{ $t('landing.journey.days') }}</dt><dd class="font-display text-[28px] md:text-[32px] font-600 leading-none">{{ trip.days }}</dd></div>
              <div class="flex flex-col-reverse"><dt class="text-[14px] text-ink-2">{{ $t('landing.journey.islands') }}</dt><dd class="font-display text-[28px] md:text-[32px] font-600 leading-none">{{ trip.islands }}</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <!-- routes: their photos pinned on the map, like a phone's photo map -->
      <section id="rute" class="sheet bg-teal-700 text-white px-4 sm:px-6 pt-16 md:pt-20 pb-12 scroll-mt-16" aria-labelledby="rute-title" style="--sheet:#0A4F55">
        <span class="sheet-tab" style="--tab-fg:#F6C453">{{ $t('landing.routes.eyebrow') }}</span>
        <div class="max-w-[1200px] mx-auto">
          <div class="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 mb-8">
            <div class="max-w-[640px]">
              <h2 id="rute-title" class="font-display text-[clamp(34px,4.6vw,60px)] font-600 tracking-[-.035em] leading-[1]">{{ $t('landing.routes.title') }}</h2>
            </div>
            <div class="max-w-[40ch]">
              <p class="text-[16px] leading-[1.6] text-teal-100">{{ $t('landing.routes.sub') }}</p>
              <NuxtLink :to="localePath('/rute')" class="inline-flex items-center gap-1 mt-3 text-[14px] font-700 text-sun hover:text-white transition-colors">{{ $t('landing.carousel.seeAll') }} <i class="i-lucide-arrow-right text-[16px]" aria-hidden="true" /></NuxtLink>
            </div>
          </div>
          <LandingRouteMap v-if="routes.length" :routes="routes" />
        </div>
      </section>

      <!-- the sample trip, day by day, as postcards beside the map -->
      <section id="jalan" class="sheet sheet-warm px-4 sm:px-6 pt-16 md:pt-20 pb-24 scroll-mt-16" aria-labelledby="jalan-title" style="--sheet:#FFF3E3">
        <span class="sheet-tab" style="--tab-fg:#B8521F">{{ $t('landing.journey.eyebrow') }}</span>
        <div class="max-w-[1200px] mx-auto">
          <div class="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <h2 id="jalan-title" class="font-display text-[clamp(34px,4.6vw,60px)] font-600 tracking-[-.035em] leading-[1] max-w-[14ch]">{{ $t('landing.journey.title') }}</h2>
            </div>
            <p class="text-[16px] leading-[1.6] text-ink-2 max-w-[40ch]">{{ $t('landing.journey.sub') }}</p>
          </div>
          <LandingJourney />
        </div>
      </section>

      <!-- everything a trip needs: luggage tags on a line -->
      <section id="fitur" class="sheet bg-sun px-4 sm:px-6 pt-16 md:pt-20 pb-24 scroll-mt-16" aria-labelledby="fitur-title" style="--sheet:#F6C453">
        <span class="sheet-tab" style="--tab-fg:#10262B">{{ $t('landing.rail.eyebrow') }}</span>
        <div class="max-w-[1200px] mx-auto">
          <h2 id="fitur-title" class="font-display text-[clamp(34px,4.6vw,60px)] font-600 tracking-[-.035em] leading-[1] max-w-[16ch]">{{ $t('landing.rail.title') }}</h2>
          <ul class="tagline" role="list">
            <li v-for="(r, i) in rail" :key="r.href" class="tag-wrap">
              <a v-pop :href="r.href" class="ltag" :style="{ '--bg': TAGS[i % TAGS.length]!.bg, '--fg': TAGS[i % TAGS.length]!.fg, '--r': TAGS[i % TAGS.length]!.r + 'deg', '--d': i * 80 + 'ms' }">
                <span class="ltag-hole" aria-hidden="true" />
                <i :class="r.icon" class="text-[30px]" aria-hidden="true" />
                <b class="font-display text-[19px] font-600 leading-tight">{{ $t(r.label) }}</b>
                <span class="text-[14px] leading-[1.45] opacity-90">{{ $t(r.desc) }}</span>
              </a>
            </li>
          </ul>
        </div>
      </section>

      <!-- feature boards: each its own colour, the app pinned on like paper -->
      <div class="sheet bg-paper px-4 sm:px-6 pt-14 md:pt-20 pb-28 md:pb-36" style="--sheet:#FBFAF5">
        <span class="sheet-tab" style="--tab-fg:#0A4F55">{{ $t('landing.boardsTab') }}</span>
        <div class="max-w-[1200px] mx-auto flex flex-col gap-8">
          <!-- hari -->
          <section id="hari" class="board" style="--bg:#CFE7F0" aria-labelledby="hari-title">
            <div class="board-text">
              <p class="eyebrow-pill bg-white/70 text-teal-700">{{ $t('landing.hari.tag') }}</p>
              <h3 id="hari-title" class="board-title">{{ $t('landing.hari.title') }}</h3>
              <p class="board-body">{{ $t('landing.hari.body') }}</p>
              <ul class="board-points">
                <li v-for="k in ['p1', 'p2']" :key="k"><i class="i-lucide-map-pin" aria-hidden="true" /> {{ $t('landing.hari.' + k) }}</li>
              </ul>
            </div>
            <div class="board-art">
              <div v-pop class="paper lx-pin" style="--r:-1.5deg; --pin:#F0713A">
                <div class="flex justify-between items-baseline px-1 pb-2"><div class="text-[16px] font-700">{{ $t('landing.hari.demoDate') }}</div><div class="text-[14px] font-700 text-teal-700 tabular-nums">Rp 745.000</div></div>
                <div class="row">
                  <span class="row-ic bg-[#CFE7F0] text-teal-700"><i class="i-lucide-ticket" /></span>
                  <span class="row-time">05.30</span>
                  <span class="flex-1 min-w-0"><b class="block text-[14px]">{{ $t('landing.hari.demoAct1') }}</b><span class="text-[12px] text-ink-2">{{ $t('landing.hari.demoAct1sub') }}</span></span>
                  <span class="row-cost">150rb</span>
                </div>
                <div class="row">
                  <span class="row-ic bg-[#FCE7B0] text-[#8A6314]"><i class="i-lucide-utensils" /></span>
                  <span class="row-time">12.30</span>
                  <span class="flex-1 min-w-0"><b class="block text-[14px]">{{ $t('landing.hari.demoAct2') }}</b><span class="text-[12px] text-ink-2">{{ $t('landing.hari.demoAct2sub') }}</span></span>
                  <span class="row-cost">185rb</span>
                </div>
              </div>
              <div v-pop class="sticky-note lx-tape" style="--r:3deg; --d:350ms; --tape:#9ED3E6">
                <i class="i-lucide-sticky-note text-[18px]" aria-hidden="true" />
                <span>{{ $t('landing.hari.demoNote') }}</span>
              </div>
            </div>
          </section>

          <!-- anggaran -->
          <section id="anggaran" class="board is-flip" style="--bg:#FCE7B0" aria-labelledby="anggaran-title">
            <div class="board-text">
              <p class="eyebrow-pill bg-white/70 text-[#8A6314]">{{ $t('landing.anggaran.tag') }}</p>
              <h3 id="anggaran-title" class="board-title">{{ $t('landing.anggaran.title') }}</h3>
              <p class="board-body">{{ $t('landing.anggaran.body') }}</p>
              <ul class="board-points">
                <li v-for="k in ['p1', 'p2']" :key="k"><i class="i-lucide-map-pin" aria-hidden="true" /> {{ $t('landing.anggaran.' + k) }}</li>
              </ul>
            </div>
            <div class="board-art">
              <div v-pop class="paper lx-pin flex gap-5 flex-wrap items-center" style="--r:1.6deg; --pin:#0E6E76">
                <div class="w-36 h-36 shrink-0 rounded-full flex items-center justify-center mx-auto" style="background:conic-gradient(#0E6E76 0% 34%,#F0713A 34% 58%,#F6C453 58% 74%,#9ED3E6 74% 92%,#EDE9DA 92% 100%)" role="img" :aria-label="`Rp 2,4jt ${$t('landing.anggaran.of')} Rp 3,1jt`">
                  <div class="w-24 h-24 rounded-full bg-white flex flex-col items-center justify-center">
                    <div class="text-[20px] font-700 tabular-nums">Rp 2,4jt</div>
                    <div class="text-[12px] text-ink-2 mt-0.5 tabular-nums">{{ $t('landing.anggaran.of') }} Rp 3,1jt</div>
                  </div>
                </div>
                <div class="flex-1 min-w-[160px] flex flex-col gap-2">
                  <div v-for="c in budgetCats" :key="c.k" class="flex justify-between text-[14px]">
                    <span class="flex gap-2 items-center"><span class="w-3 h-3 rounded-full" :style="{ background: c.color }" aria-hidden="true" />{{ $t('landing.anggaran.' + c.k) }}</span>
                    <span class="font-700 tabular-nums">{{ c.v }}</span>
                  </div>
                </div>
              </div>
              <div v-pop class="sticky-note lx-tape" style="--r:-2.5deg; --d:350ms; --note:#fff; --tape:#F4A6A0">
                <i class="i-lucide-layers text-[18px]" aria-hidden="true" />
                <span>{{ $t('landing.anggaran.versionNote') }}</span>
              </div>
            </div>
          </section>

          <!-- guides -->
          <section id="panduan" class="board is-dark" style="--bg:#2F6B54" aria-labelledby="panduan-title">
            <div class="board-text">
              <p class="eyebrow-pill bg-sun text-ink">{{ $t('landing.guides.tag') }}</p>
              <h3 id="panduan-title" class="board-title">{{ $t('landing.guides.title') }}</h3>
              <p class="board-body">{{ $t('landing.guides.body') }}</p>
              <ul class="board-points">
                <li v-for="k in ['p1', 'p2', 'p3', 'p4']" :key="k"><i class="i-lucide-map-pin" aria-hidden="true" /> {{ $t('landing.guides.' + k) }}</li>
              </ul>
              <NuxtLink :to="localePath('/kurasi')" class="inline-flex items-center gap-1 mt-5 bg-sun text-ink hover:text-ink rounded-btn h-11 px-5 text-[14px] font-700">{{ $t('landing.guides.cta') }} <i class="i-lucide-arrow-right text-[16px]" aria-hidden="true" /></NuxtLink>
            </div>
            <div v-if="guides.length" class="board-art grid gap-6" style="grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr))">
              <div v-for="(d, i) in guides.slice(0, 2)" :key="d.id" v-pop class="lx-pin guide-pin" :style="{ '--r': (i ? 2 : -2) + 'deg', '--d': i * 150 + 'ms', '--pin': i ? '#F6C453' : '#F0713A' }">
                <GuideDestinationCard :destination="d" />
              </div>
            </div>
          </section>

          <!-- pengeluaran + barang -->
          <div class="grid gap-8" style="grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))">
            <section id="pengeluaran" class="board is-stack" style="--bg:#F8D9C8" aria-labelledby="pengeluaran-title">
              <div class="relative h-[190px]" aria-hidden="true">
                <div v-pop class="snap lx-tape" style="--r:-4deg; --tape:#F6C453"><img src="/img/img-budget.jpg" alt="" width="1000" height="667" loading="lazy"></div>
                <ul v-pop class="receipt" style="--d:250ms">
                  <li v-for="r in expenseRows" :key="r.k"><i :class="r.icon" /><span>{{ $t('landing.expenses.' + r.k) }}</span><b>{{ r.v }}</b></li>
                </ul>
              </div>
              <div>
                <p class="eyebrow-pill bg-white/70 text-peach-fg">{{ $t('landing.expenses.tag') }}</p>
                <h3 id="pengeluaran-title" class="board-title is-sm">{{ $t('landing.expenses.title') }}</h3>
                <p class="board-body">{{ $t('landing.expenses.body') }}</p>
              </div>
            </section>
            <section id="barang" class="board is-stack" style="--bg:#DCD3F0" aria-labelledby="barang-title">
              <div class="relative h-[190px]" aria-hidden="true">
                <div v-pop class="snap lx-tape" style="--r:3deg; --tape:#9ED3E6"><img src="/img/img-items.webp" alt="" loading="lazy"></div>
                <ul v-pop class="checklist lx-pin" style="--r:-2deg; --d:250ms; --pin:#2F6B54">
                  <li class="done"><span class="box"><i class="i-lucide-check" /></span><s>{{ $t('landing.packing.item1') }}</s></li>
                  <li><span class="box" /><span>{{ $t('landing.packing.item2') }} <em>{{ $t('landing.packing.must') }}</em></span></li>
                  <li><span class="box" /><span>{{ $t('landing.packing.item3') }}</span></li>
                </ul>
              </div>
              <div>
                <p class="eyebrow-pill bg-white/70 text-[#4B3A7A]">{{ $t('landing.packing.tag') }}</p>
                <h3 id="barang-title" class="board-title is-sm">{{ $t('landing.packing.title') }}</h3>
                <p class="board-body">{{ $t('landing.packing.body') }}</p>
              </div>
            </section>
          </div>

          <!-- outfit + anggota -->
          <div class="grid gap-8" style="grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))">
            <section id="outfit" class="board is-stack" style="--bg:#F7D2DA" aria-labelledby="outfit-title">
              <div>
                <p class="eyebrow-pill bg-white/70 text-[#8C2F45]">{{ $t('landing.outfit.tag') }}</p>
                <h3 id="outfit-title" class="board-title is-sm">{{ $t('landing.outfit.title') }}</h3>
                <p class="board-body">{{ $t('landing.outfit.body') }}</p>
              </div>
              <dl v-pop class="paper lx-pin flex flex-col gap-3" style="--r:1.4deg; --pin:#B8521F">
                <div v-for="o in outfitRows" :key="o.k" class="flex gap-3 items-center">
                  <span class="row-ic bg-[#F7D2DA] text-[#8C2F45]" aria-hidden="true"><i :class="o.icon" /></span>
                  <div class="flex-1 min-w-0"><dt class="text-[12px] text-ink-2">{{ $t('landing.outfit.' + o.k) }}</dt><dd class="text-[14px] font-600">{{ $t('landing.outfit.' + o.k + 'Val') }}</dd></div>
                </div>
              </dl>
            </section>
            <section id="anggota" class="board is-stack is-dark" style="--bg:#10262B" aria-labelledby="anggota-title">
              <div>
                <p class="eyebrow-pill bg-sun text-ink">{{ $t('landing.sharing.tag') }}</p>
                <h3 id="anggota-title" class="board-title is-sm">{{ $t('landing.sharing.title') }}</h3>
                <p class="board-body">{{ $t('landing.sharing.body') }}</p>
              </div>
              <div v-pop class="ticket" style="--r:-1.5deg">
                <div class="flex gap-3 items-center">
                  <div class="flex-1 min-w-0 bg-[#F1EEE1] rounded-[10px] px-3 py-2 text-[14px] text-ink-2 truncate">kelana.id/t/sumba-4h</div>
                  <div class="bg-primary text-white rounded-btn px-4 py-2 text-[14px] font-600 whitespace-nowrap" aria-hidden="true">{{ $t('landing.sharing.copy') }}</div>
                </div>
                <div v-for="(m, i) in members" :key="m.ini" class="flex gap-3 items-center">
                  <div class="w-9 h-9 rounded-full flex items-center justify-center text-[12px] font-700 shrink-0" :style="{ background: i ? '#9ED3E6' : '#F6C453' }" aria-hidden="true">{{ m.ini }}</div>
                  <div class="flex-1 min-w-0"><div class="text-[14px] font-700">{{ m.name }}</div><div class="text-[12px] text-ink-2">{{ $t('landing.sharing.' + m.k + 'sub') }}</div></div>
                  <div class="bg-[#DEEEEC] text-teal-700 rounded-pill px-3 py-1 text-[12px] font-700 whitespace-nowrap">{{ $t('landing.sharing.' + m.k + 'role') }}</div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      <!-- a peek inside: screens pinned on a map, a route string running between them -->
      <section id="dalam" ref="wall" class="wall sheet px-4 sm:px-6 py-20 md:py-24 scroll-mt-16" aria-labelledby="dalam-title" style="--sheet:#CFE6E3">
        <span class="sheet-tab" style="--tab-fg:#0A4F55">{{ $t('landing.inside.eyebrow') }}</span>
        <div class="absolute inset-0 overflow-hidden rounded-t-[22px]" aria-hidden="true">
          <LandingMapBackdrop />
        </div>
        <svg v-if="wallPath" class="wall-route" :class="{ on: wallOn }" aria-hidden="true">
          <defs><mask id="wall-reveal"><path :d="wallPath" fill="none" stroke="#fff" stroke-width="8" :stroke-dasharray="wallLen" :stroke-dashoffset="wallOn ? 0 : wallLen" class="wall-draw" /></mask></defs>
          <path :d="wallPath" fill="none" stroke="#B8521F" stroke-width="2.5" stroke-dasharray="2 9" stroke-linecap="round" mask="url(#wall-reveal)" />
        </svg>
        <div class="relative max-w-[1200px] mx-auto">
          <div class="flex flex-wrap gap-5 justify-between items-end">
            <div class="max-w-[560px]">
              <h2 id="dalam-title" class="font-display text-[clamp(34px,4.6vw,60px)] font-600 tracking-[-.035em] leading-[1]">{{ $t('landing.inside.title') }}</h2>
              <p class="text-[16px] leading-[1.6] text-ink-2 mt-4">{{ $t('landing.inside.body') }}</p>
            </div>
            <NuxtLink :to="localePath('/demo')" class="bg-ink hover:bg-ink-2 text-white hover:text-white rounded-btn h-12 px-6 inline-flex items-center gap-2 text-[16px] font-600 whitespace-nowrap transition-colors"><i class="i-lucide-play text-[16px]" aria-hidden="true" />{{ $t('landing.inside.tryLive') }}</NuxtLink>
          </div>
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-x-4 sm:gap-x-7 gap-y-8 sm:gap-y-10 items-start mt-14">
            <div v-for="(col, ci) in wallCols" :key="ci" class="flex flex-col gap-8 sm:gap-10" :class="['lg:mt-6', 'lg:mt-20', 'lg:mt-2', 'lg:mt-14'][ci]">
              <template v-for="(it, ii) in col" :key="ii">
                <figure v-if="it.screen" v-pop data-wall class="shot lx-pin" :style="{ '--r': it.r + 'deg', '--d': (ci * 120 + ii * 160) + 'ms', '--pin': it.pin }">
                  <img :src="it.screen" alt="" :width="it.w" :height="it.h" loading="lazy" class="w-full h-auto block rounded-[8px] bg-sand-100">
                  <figcaption>{{ $t(it.cap!) }}</figcaption>
                </figure>
                <div v-else-if="it.photo" v-pop data-wall class="wall-photo lx-tape" :style="{ '--r': it.r + 'deg', '--d': (ci * 120 + ii * 160) + 'ms', '--tape': it.pin }"><img :src="it.photo" alt="" loading="lazy"></div>
                <div v-else v-pop data-wall class="sticky-note is-wall lx-pin" :style="{ '--r': it.r + 'deg', '--d': (ci * 120 + ii * 160) + 'ms', '--note': it.note, '--pin': it.pin }">
                  <div class="text-[12px] font-700 opacity-80">{{ $t(it.label!) }}</div>
                  <div class="text-[16px] font-700 leading-[1.4] mt-1">{{ it.money || $t(it.body!) }}</div>
                  <div v-if="it.money" class="text-[13px] mt-1 opacity-80">{{ $t(it.body!) }}</div>
                </div>
              </template>
            </div>
          </div>
        </div>
      </section>

      <!-- stories, as postcards -->
      <section id="cerita" class="sheet bg-ink text-teal-100 px-4 sm:px-6 py-20 scroll-mt-16" aria-labelledby="cerita-title" style="--sheet:#10262B">
        <span class="sheet-tab" style="--tab-fg:#F6C453">{{ $t('landing.stories.eyebrow') }}</span>
        <div class="max-w-[1200px] mx-auto">
          <div class="max-w-[600px]">
            <h2 id="cerita-title" class="font-display text-[clamp(34px,4.6vw,60px)] font-600 tracking-[-.035em] leading-[1] text-white">{{ $t('landing.stories.title') }}</h2>
          </div>
          <div class="grid gap-8 mt-12" style="grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr))">
            <figure v-for="(s, i) in stories" :key="s.who" v-pop class="postcard" :style="{ '--r': [-1.6, 1.2, -0.8][i] + 'deg', '--d': i * 120 + 'ms', '--tint': ['#F6C453', '#9ED3E6', '#F4A6A0'][i] }">
              <span class="postcard-stamp" aria-hidden="true"><i class="i-lucide-plane" /></span>
              <blockquote class="flex flex-col gap-3">
                <p class="font-display text-[21px] font-600 leading-[1.3] text-ink pr-12">{{ $t('landing.stories.' + s.k + 'quote') }}</p>
                <p class="text-[14px] leading-[1.65] text-ink-2">{{ $t('landing.stories.' + s.k + 'body') }}</p>
              </blockquote>
              <figcaption class="flex gap-3 items-center mt-auto pt-4 border-t-2 border-dashed border-sand-line2">
                <div class="w-9 h-9 rounded-full text-ink flex items-center justify-center text-[12px] font-700" :style="{ background: 'var(--tint)' }" aria-hidden="true">{{ s.ini }}</div>
                <div><div class="text-[14px] font-700 text-ink">{{ s.who }}</div><div class="text-[12px] text-ink-2">{{ $t('landing.stories.' + s.k + 'trip') }}</div></div>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      <!-- harga -->
      <section id="harga" class="sheet bg-paper px-4 sm:px-6 pt-20 pb-20 scroll-mt-16" aria-labelledby="harga-title" style="--sheet:#FBFAF5">
        <span class="sheet-tab" style="--tab-fg:#B8521F">{{ $t('landing.pricing.eyebrow') }}</span>
        <div class="max-w-[1200px] mx-auto">
          <div class="flex flex-wrap gap-5 justify-between items-end">
            <div class="max-w-[560px]">
              <h2 id="harga-title" class="font-display text-[clamp(34px,4.6vw,60px)] font-600 tracking-[-.035em] leading-[1]">{{ $t('landing.pricing.title') }}</h2>
            </div>
            <BillingPeriodSwitch v-model="period" />
          </div>
          <BillingPlanCards class="mt-10" :period="period" :busy="busy" @select="start($event, period)" />
          <p class="text-[14px] text-ink-2 mt-5">{{ $t('landing.pricing.fineprint') }}</p>
        </div>
      </section>

      <!-- final cta -->
      <section class="sheet bg-[#F6E2CE] text-ink px-4 sm:px-6 pt-16 pb-20" aria-labelledby="cta-title" style="--sheet:#F6E2CE">
        <span class="sheet-tab" style="--tab-fg:#9C4718">{{ $t('landing.finalCta.eyebrow') }}</span>
        <div class="max-w-[1200px] mx-auto flex flex-wrap gap-10 items-center justify-between">
          <div class="flex-1 basis-[380px] min-w-[280px]">
            <h2 id="cta-title" class="font-display text-[clamp(36px,5vw,64px)] font-600 tracking-[-.035em] leading-[1]">{{ $t('landing.finalCta.title') }}</h2>
            <p class="text-[16px] leading-[1.6] text-ink-2 mt-4 max-w-[420px]">{{ $t('landing.finalCta.body') }}</p>
            <div class="flex gap-3 flex-wrap mt-8">
              <NuxtLink :to="appHref" class="bg-primary hover:bg-primary-hover text-white hover:text-white rounded-btn h-12 px-6 inline-flex items-center text-[16px] font-700 transition-colors">{{ $t('landing.finalCta.tryFree') }}</NuxtLink>
              <a href="#harga" class="bg-white border border-sand-line hover:border-sand-line3 text-ink hover:text-ink rounded-btn h-12 px-6 inline-flex items-center text-[16px] font-600 transition-colors">{{ $t('landing.finalCta.seePricing') }}</a>
            </div>
          </div>
          <div class="flex-[0_1_420px] min-w-[260px] relative h-[300px] hidden sm:block" aria-hidden="true">
            <div v-pop class="cta-photo lx-tape right-[4%] top-0 w-[62%] h-[70%]" style="--r:3deg; --tape:#F6C453"><img src="/img/photo-ubud.jpg" alt="" loading="lazy"></div>
            <div v-pop class="cta-photo lx-tape left-0 bottom-2 w-[48%] h-[58%]" style="--r:-5deg; --d:200ms; --tape:#9ED3E6"><img src="/img/photo-sumba.jpg" alt="" loading="lazy"></div>
          </div>
        </div>
      </section>
    </main>

    <!-- footer -->
    <footer class="bg-ink text-teal-deep px-6 py-8">
      <div class="max-w-[1200px] mx-auto flex flex-wrap gap-5 justify-between items-center">
        <CoreLogo :size="26" :text-size="16" variant="light" :weight="800" />
        <nav :aria-label="$t('landing.nav.menu')" class="flex gap-x-5 gap-y-2 flex-wrap text-[14px]">
          <a v-for="a in anchors" :key="a.href" :href="a.href" class="text-teal-deep hover:text-white transition-colors">{{ $t(a.label) }}</a>
          <NuxtLink :to="localePath('/kurasi')" class="text-teal-deep hover:text-white transition-colors">{{ $t('landing.nav.guides') }}</NuxtLink>
          <NuxtLink :to="appHref" class="text-teal-deep hover:text-white transition-colors">{{ $t('landing.footer.openApp') }}</NuxtLink>
        </nav>
        <p class="text-[14px] text-teal-soft2">{{ $t('landing.footer.madeIn') }}</p>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* pinned hero: the section is tall, the stage sticks while the scroll drives the globe */
/* tucked under the 64px sticky header so the stage is exactly one screen from the start */
.hero { position: relative; height: 320vh; margin-top: calc(-64px - var(--safe-t, 0px)); }
/* a morning sky: clear blue up top, warming to sunrise orange where the globe rises */
.hero-stick { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: hidden; background: linear-gradient(180deg, #7CC6E4 0%, #A9DAEC 24%, #E3F0EC 46%, #FFD8B0 72%, #FFBF8E 100%); }
.hero-shade { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(56% 40% at 50% 38%, rgba(255, 253, 247, .42) 0%, rgba(255, 253, 247, 0) 70%); }
.hero-intro { position: absolute; left: 0; right: 0; top: calc(64px + var(--safe-t, 0px) + 11vh); text-align: center; padding: 0 20px; will-change: transform, opacity; }
.hero-title { font-size: clamp(42px, 7vw, 92px); font-weight: 600; line-height: 1; letter-spacing: -.035em; margin: 18px auto 0; }
.word-mask { display: inline-block; overflow: hidden; vertical-align: bottom; padding-bottom: .08em; margin-right: .22em; }
.word-mask:last-child { margin-right: 0; }
.word { display: inline-block; animation: word-up .9s cubic-bezier(.2, .9, .2, 1) both; }
@keyframes word-up { from { transform: translateY(110%); opacity: 0; } }
.hero-hint { position: absolute; left: 50%; bottom: 26px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 10px; font-size: 13px; font-weight: 600; color: #33474C; transition: opacity .3s; }
.hint-line { width: 2px; height: 34px; border-radius: 2px; background: linear-gradient(#B8521F, rgba(184, 82, 31, 0)); animation: hint 1.8s ease-in-out infinite; transform-origin: top; }
@keyframes hint { 0% { transform: scaleY(0); } 50% { transform: scaleY(1); } 100% { transform: scaleY(1); opacity: 0; } }
.hero-stats { position: absolute; z-index: 2; left: 16px; top: calc(64px + var(--safe-t, 0px) + 14px); background: rgba(255, 255, 255, .92); border: 1px solid #EDE9DA; border-radius: 20px; padding: 14px 18px; box-shadow: 0 20px 40px -24px rgba(16, 38, 43, .35); opacity: 0; transform: translateY(-12px); transition: opacity .4s, transform .4s; }
.hero-stats.on { opacity: 1; transform: none; }
@media (min-width: 768px) { .hero-stats { left: max(32px, calc(50% - 568px)); top: calc(64px + var(--safe-t, 0px) + 24px); } }
@media (prefers-reduced-motion: reduce) { .word, .hint-line { animation: none; } }
/* ---- sections below the hero ---- */
.eyebrow-pill { display: inline-flex; align-items: center; gap: 6px; border-radius: 999px; padding: 5px 12px; font-size: 13px; font-weight: 700; }

/* luggage tags hanging from a line */
.tagline { position: relative; display: flex; gap: 14px; overflow-x: auto; margin: 36px -16px 0; padding: 0 16px 24px; scrollbar-width: none; background: linear-gradient(#10262B, #10262B) 0 10px / 100% 2px no-repeat; background-attachment: local; }
.tagline::-webkit-scrollbar { display: none; }
.tag-wrap { position: relative; flex: 0 0 160px; padding-top: 36px; transform-origin: 50% 10px; }
.tag-wrap::before { content: ''; position: absolute; z-index: 2; left: 50%; top: 10px; width: 2px; height: 47px; margin-left: -1px; background: #10262B; border-radius: 2px; }
.tag-wrap:hover { animation: swing 1.1s ease-in-out; }
@keyframes swing { 20% { transform: rotate(5deg); } 45% { transform: rotate(-3.5deg); } 70% { transform: rotate(1.5deg); } 100% { transform: none; } }
.ltag {
  position: relative; display: flex; flex-direction: column; gap: 8px; height: 100%; padding: 40px 18px 20px;
  background: var(--bg); color: var(--fg); border-radius: 16px; rotate: var(--r); transform-origin: 50% 0;
  clip-path: polygon(30px 0, calc(100% - 30px) 0, 100% 30px, 100% 100%, 0 100%, 0 30px);
  filter: drop-shadow(0 16px 18px rgba(16, 38, 43, .18));
}
.ltag:hover { color: var(--fg); }
.ltag-hole { position: absolute; top: 16px; left: 50%; width: 16px; height: 16px; margin-left: -8px; border-radius: 50%; background: #F6C453; box-shadow: inset 0 2px 3px rgba(0, 0, 0, .3); }
@media (min-width: 1100px) { .tagline { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); overflow: visible; margin-inline: 0; padding-inline: 0; } }

/* feature boards */
.board { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 36px 56px; padding: clamp(24px, 4vw, 52px); border-radius: 32px; background: var(--bg); color: #10262B; }
.board.is-flip { flex-direction: row-reverse; }
.board.is-stack { flex-direction: column; flex-wrap: nowrap; align-items: stretch; gap: 30px; }
.board.is-dark { color: #fff; }
.board-text { flex: 1 1 320px; max-width: 470px; }
.board-art { position: relative; flex: 1 1 340px; min-width: 0; }
.board-title { font-family: 'Bricolage Grotesque', system-ui, sans-serif; font-size: clamp(30px, 3.4vw, 44px); font-weight: 600; letter-spacing: -.03em; line-height: 1.04; margin-top: 14px; }
.board-title.is-sm { font-size: clamp(26px, 2.6vw, 32px); }
.board-body { font-size: 16px; line-height: 1.6; color: #33474C; margin-top: 12px; }
.is-dark .board-body { color: rgba(255, 255, 255, .84); }
.board-points { margin-top: 14px; display: grid; gap: 8px; font-size: 14px; }
.board-points li { display: flex; gap: 8px; align-items: flex-start; }
.board-points i { flex-shrink: 0; margin-top: 2px; font-size: 16px; color: #B8521F; }
.is-dark .board-points i { color: #F6C453; }
.paper { position: relative; background: #fff; color: #10262B; border-radius: 16px; padding: 16px; rotate: var(--r, 0deg); box-shadow: 0 30px 46px -30px rgba(16, 38, 43, .6); }
.row { display: flex; gap: 12px; align-items: center; background: #F7F5EE; border-radius: 12px; padding: 10px 12px; margin-top: 8px; }
.row-ic { width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 17px; }
.row-time { width: 42px; flex-shrink: 0; font-size: 14px; font-weight: 700; color: #33474C; font-variant-numeric: tabular-nums; }
.row-cost { font-size: 14px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
.sticky-note { position: relative; display: flex; gap: 10px; width: min(300px, 88%); margin: -12px 4% 0 auto; padding: 18px 16px 16px; border-radius: 4px; background: var(--note, #F6C453); color: #10262B; font-size: 14px; font-weight: 600; line-height: 1.45; rotate: var(--r); box-shadow: 0 20px 28px -20px rgba(16, 38, 43, .65); }
.sticky-note > i { flex-shrink: 0; margin-top: 1px; }
.sticky-note.is-wall { display: block; width: auto; margin: 0; }
.guide-pin { position: relative; rotate: var(--r); }
.snap { position: absolute; left: 0; top: 10px; width: 58%; height: 170px; rotate: var(--r); border: 8px solid #fff; border-radius: 4px; background: #fff; box-shadow: 0 24px 34px -22px rgba(16, 38, 43, .6); }
.snap img, .wall-photo img, .cta-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
.receipt { position: absolute; right: 0; top: 0; width: 54%; padding: 12px 14px 8px; background: #fff; rotate: 3deg; font-size: 13px; box-shadow: 0 24px 34px -22px rgba(16, 38, 43, .6); }
.receipt::after { content: ''; position: absolute; left: 0; right: 0; bottom: -8px; height: 8px; background: radial-gradient(circle at 6px 0, #fff 6px, transparent 6.5px) 0 0 / 12px 8px repeat-x; }
.receipt li { display: flex; gap: 8px; align-items: center; padding: 6px 0; border-bottom: 1px dashed #E4DECB; }
.receipt li:last-child { border-bottom: 0; }
.receipt span { flex: 1; min-width: 0; }
.receipt b { font-variant-numeric: tabular-nums; }
.checklist { position: absolute; right: 0; top: 16px; width: 56%; display: flex; flex-direction: column; gap: 10px; padding: 18px 14px 14px; background: #fff; border-radius: 12px; rotate: var(--r); font-size: 14px; box-shadow: 0 24px 34px -22px rgba(16, 38, 43, .6); }
.checklist li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 8px; align-items: start; line-height: 1.35; }
.checklist .box { width: 18px; height: 18px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; border: 2px solid #0E6E76; border-radius: 6px; }
.checklist .done .box { background: #0E6E76; color: #fff; font-size: 12px; }
.checklist .done s { color: #566669; }
.checklist em { font-style: normal; background: #FCE3D3; color: #9C4718; border-radius: 999px; padding: 1px 8px; font-size: 12px; font-weight: 700; }
.ticket { position: relative; display: flex; flex-direction: column; gap: 12px; padding: 18px; background: #fff; color: #10262B; border-radius: 18px; rotate: var(--r); box-shadow: 0 30px 46px -26px rgba(0, 0, 0, .7); }
.ticket::before, .ticket::after { content: ''; position: absolute; top: 50%; width: 22px; height: 22px; margin-top: -11px; border-radius: 50%; background: #10262B; }
.ticket::before { left: -11px; }
.ticket::after { right: -11px; }

/* the wall */
.wall { background: #CFE6E3; }
.wall-route { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
.wall-draw { transition: stroke-dashoffset 3.2s cubic-bezier(.5, 0, .3, 1) .4s; }
.wall > .relative { z-index: 2; }
.shot { position: relative; padding: 8px 8px 10px; background: #fff; border-radius: 10px; rotate: var(--r); box-shadow: 0 28px 44px -28px rgba(16, 38, 43, .6); }
.shot figcaption { padding: 8px 4px 0; font-size: 12px; font-weight: 700; color: #33474C; }
@media (max-width: 640px) { .sticky-note.is-wall { padding: 14px 12px 12px; } .sticky-note.is-wall .text-\[16px\] { font-size: 14px; } .shot { padding: 5px 5px 7px; } }
.wall-photo { position: relative; height: clamp(110px, 22vw, 150px); border: 8px solid #fff; border-radius: 4px; background: #fff; rotate: var(--r); box-shadow: 0 24px 36px -24px rgba(16, 38, 43, .6); }

/* stories and the close */
.postcard { position: relative; display: flex; flex-direction: column; padding: 26px 24px 22px; background: #FFFDF7; color: #10262B; border-radius: 14px; border-top: 10px solid var(--tint); rotate: var(--r); box-shadow: 0 34px 54px -30px rgba(0, 0, 0, .8); }
.postcard-stamp { position: absolute; top: 20px; right: 20px; width: 46px; height: 54px; display: flex; align-items: center; justify-content: center; font-size: 22px; background: var(--tint); border-radius: 3px; rotate: 6deg; outline: 2px dashed rgba(16, 38, 43, .4); outline-offset: -5px; }
.cta-photo { position: absolute; rotate: var(--r); border: 8px solid #fff; border-radius: 4px; background: #fff; box-shadow: 0 34px 50px -30px rgba(0, 0, 0, .6); }
</style>

<style>
/* landing-wide pieces, also used by the landing components */
.nav-pill, .nav-menu { background: rgba(255, 253, 247, .86); backdrop-filter: blur(16px) saturate(1.4); -webkit-backdrop-filter: blur(16px) saturate(1.4); border: 1px solid rgba(255, 255, 255, .8); box-shadow: 0 14px 34px -18px rgba(16, 38, 43, .45); }
.nav-pill { border-radius: 999px; }
.nav-menu { border-radius: 20px; }
/* sections are documents in a pile: the pages behind peek out above each one,
   and its label sits on an index tab */
.sheet {
  position: relative; z-index: 3; margin-top: -40px; border-radius: 20px 20px 0 0;
  box-shadow:
    0 -7px 0 -3px color-mix(in srgb, var(--sheet, #FBFAF5) 90%, #10262B),
    0 -14px 0 -7px color-mix(in srgb, var(--sheet, #FBFAF5) 80%, #10262B),
    0 -20px 34px -22px rgba(16, 38, 43, .45);
}
.sheet-warm { background: #FFF3E3; }
.sheet-tab {
  position: absolute; top: -33px; left: max(24px, calc(50% - 600px)); height: 34px; padding: 0 18px;
  display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
  background: var(--sheet); color: var(--tab-fg); border-radius: 12px 12px 0 0;
  font-size: 13px; font-weight: 800; letter-spacing: .02em;
}
.sheet-tab::before, .sheet-tab::after { content: ''; position: absolute; bottom: 0; width: 12px; height: 12px; }
.sheet-tab::before { left: -12px; background: radial-gradient(circle at 0 0, transparent 11.5px, var(--sheet) 12px); }
.sheet-tab::after { right: -12px; background: radial-gradient(circle at 100% 0, transparent 11.5px, var(--sheet) 12px); }
@media (max-width: 640px) { .sheet { margin-top: -30px; border-radius: 16px 16px 0 0; } .sheet-tab { left: 16px; height: 30px; top: -29px; padding: 0 14px; font-size: 12px; } }
/* v-pop: dropped in and pinned */
.pop { opacity: 0; }
.pop.is-in { animation: lx-drop .8s cubic-bezier(.2, 1.25, .35, 1) var(--d, 0ms) both; }
@keyframes lx-drop { 0% { opacity: 0; transform: translateY(-46px) scale(1.12); } 55% { opacity: 1; } 100% { opacity: 1; transform: none; } }
/* a push pin at the top centre */
.lx-pin::before {
  content: ''; position: absolute; z-index: 4; top: -9px; left: 50%; width: 18px; height: 18px; margin-left: -9px; border-radius: 50%;
  background: radial-gradient(circle at 35% 32%, rgba(255, 255, 255, .75) 0 2px, transparent 3px), var(--pin, #F0713A);
  box-shadow: 0 4px 5px rgba(16, 38, 43, .35), inset -2px -3px 4px rgba(0, 0, 0, .22);
}
.pop.lx-pin::before { opacity: 0; }
.pop.is-in.lx-pin::before { animation: lx-pin-in .3s ease-out calc(var(--d, 0ms) + .55s) both; }
@keyframes lx-pin-in { from { opacity: 0; transform: translateY(-16px) scale(1.7); } to { opacity: 1; transform: none; } }
/* a strip of tape across the top */
.lx-tape::after {
  content: ''; position: absolute; z-index: 4; top: -14px; left: 50%; width: 88px; height: 26px; margin-left: -44px; rotate: -4deg;
  background: var(--tape, #F6E2CE); opacity: .88; box-shadow: 0 2px 4px rgba(16, 38, 43, .12);
  clip-path: polygon(0 8%, 4% 0, 8% 10%, 12% 0, 16% 8%, 20% 0, 80% 0, 84% 8%, 88% 0, 92% 10%, 96% 0, 100% 8%, 100% 92%, 96% 100%, 92% 90%, 88% 100%, 84% 92%, 80% 100%, 20% 100%, 16% 92%, 12% 100%, 8% 90%, 4% 100%, 0 92%);
}
@media (prefers-reduced-motion: reduce) { .wall-draw { transition: none; } }
</style>

