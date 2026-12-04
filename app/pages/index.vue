<script setup lang="ts">
import { PLAN_LIST, type BillingPeriod, type Plan } from '#shared/utils/plans'
import { JOURNEY } from '~/utils/journey'

/**
 * Landing, night edition. One idea runs the page: a trip is a journey you can
 * see. The hero is a globe that scroll drives to Indonesia and along a sample
 * route; then the app assembles in floating panels, the route plays day by
 * day, real routes slide by as photo cards, and the plans close it out.
 * Self-contained look (night palette, Funnel type) scoped to this page.
 */
definePageMeta({ layout: 'blank', public: true })
const { t, locale } = useI18n()
useHead({ title: () => t('landing2.metaTitle'), htmlAttrs: { class: 'landing-night-html' } })
const session = useSessionStore()
const localePath = useLocalePath()
const appHref = computed(() => localePath(session.authed ? '/beranda' : '/masuk'))
const { busy, start } = useCheckout()
const { rp } = useMoney()

/* ---- hero: scroll drives the globe ---- */
const hero = ref<HTMLElement>()
const heroP = ref(0)
const trip = ref({ km: 0, days: 0, islands: 0 })
function onGlobe(t: number) {
  if (t <= 0) { trip.value = { km: 0, days: 0, islands: 0 }; return }
  const a = journeyAt(t)
  trip.value = { km: a.km, days: a.days, islands: a.islands }
}
function onScroll() {
  const el = hero.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const span = el.offsetHeight - window.innerHeight
  heroP.value = Math.max(0, Math.min(1, -r.top / Math.max(1, span)))
}
// the intro text clears out while the globe flies in
const introOut = computed(() => Math.min(1, heroP.value / 0.22))

/* ---- routes gallery ---- */
const { templates } = useTemplatesList()
const routes = computed(() => templates.value.slice(0, 8))
const gallery = ref<HTMLElement>()
function slide(dir: number) {
  const g = gallery.value
  if (g) g.scrollBy({ left: dir * Math.min(g.clientWidth * 0.8, 420), behavior: 'smooth' })
}

/* ---- plans ---- */
const period = ref<BillingPeriod>('1m')
const PERIODS: BillingPeriod[] = ['1m', '3m', '12m']
function feats(p: Plan): string[] {
  return [
    p.maxTrips === 1 ? t('billing.feat.tripOne') : t('billing.feat.trips', { n: p.maxTrips }),
    t('billing.feat.members', { n: p.maxMembers }),
    p.maxBudgetVersions == null ? t('billing.feat.versions') : t('billing.feat.versionOne'),
    p.guides ? t('billing.feat.guides') : t('billing.feat.publicGuides'),
  ]
}

/* ---- reveal on scroll (GSAP), parallax panels ---- */
onMounted(async () => {
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  onScroll()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const { gsap } = await import('gsap')
  const { ScrollTrigger } = await import('gsap/ScrollTrigger')
  gsap.registerPlugin(ScrollTrigger)
  gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
    gsap.from(el, { y: 40, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } })
  })
  if (window.innerWidth > 860) {
    gsap.utils.toArray<HTMLElement>('[data-depth]').forEach((el) => {
      const d = Number(el.dataset.depth || 1)
      gsap.fromTo(el, { y: 90 * d }, { y: -60 * d, ease: 'none', scrollTrigger: { trigger: '#rakit', start: 'top bottom', end: 'bottom top', scrub: true } })
    })
  }
  gsap.from('.word', { yPercent: 110, opacity: 0, stagger: 0.06, duration: 0.9, ease: 'power4.out', delay: 0.1 })
})
onBeforeUnmount(() => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll) })

const words = computed(() => t('landing2.hero.title').split(' '))
const lang = computed<'id' | 'en'>(() => (locale.value === 'en' ? 'en' : 'id'))
const sumba = JOURNEY[JOURNEY.length - 1]!
const BENTO = [
  { k: 'days', icon: 'i-lucide-calendar-days' },
  { k: 'budget', icon: 'i-lucide-wallet' },
  { k: 'split', icon: 'i-lucide-split' },
  { k: 'packing', icon: 'i-lucide-backpack' },
  { k: 'guides', icon: 'i-lucide-compass' },
  { k: 'offline', icon: 'i-lucide-wifi-off' },
]
</script>

<template>
  <div class="night">
    <!-- floating glass navigation -->
    <header class="nav-wrap">
      <nav class="nav" :aria-label="$t('landing2.nav.label')">
        <NuxtLink :to="localePath('/')" class="brand"><span class="brand-dot" aria-hidden="true" />kelana</NuxtLink>
        <div class="nav-links">
          <NuxtLink :to="localePath('/rute')">{{ $t('landing2.nav.routes') }}</NuxtLink>
          <NuxtLink :to="localePath('/kurasi')">{{ $t('landing2.nav.guides') }}</NuxtLink>
          <a href="#paket">{{ $t('landing2.nav.plans') }}</a>
        </div>
        <LayoutLangSwitch class="lang" />
        <ClientOnly>
          <NuxtLink v-if="!session.authed" :to="localePath('/masuk')" class="nav-in">{{ $t('landing2.nav.signIn') }}</NuxtLink>
          <NuxtLink :to="appHref" class="btn-sun btn-sm">{{ session.authed ? $t('landing2.nav.open') : $t('landing2.nav.start') }}</NuxtLink>
          <template #fallback><NuxtLink :to="localePath('/masuk')" class="btn-sun btn-sm">{{ $t('landing2.nav.start') }}</NuxtLink></template>
        </ClientOnly>
      </nav>
    </header>

    <main>
      <!-- 1. hero: the scroll flies the globe to Indonesia and along the trip -->
      <section ref="hero" class="hero" aria-labelledby="hero-title">
        <div class="hero-stick">
          <LandingNightGlobe :progress="heroP" @at="onGlobe" />
          <div class="hero-shade" aria-hidden="true" />
          <div class="hero-intro" :style="{ opacity: 1 - introOut, transform: `translateY(${-introOut * 60}px)`, pointerEvents: introOut > 0.6 ? 'none' : 'auto' }">
            <p class="eyebrow-n">{{ $t('landing2.hero.eyebrow') }}</p>
            <h1 id="hero-title" class="hero-title"><span v-for="(w, i) in words" :key="i" class="word-mask"><span class="word" :class="{ sun: i >= words.length - 2 }">{{ w }}</span></span></h1>
            <p class="hero-lede">{{ $t('landing2.hero.lede') }}</p>
            <div class="hero-cta">
              <NuxtLink :to="appHref" class="btn-sun">{{ $t('landing2.hero.cta') }}</NuxtLink>
              <a href="#jalan" class="btn-glass">{{ $t('landing2.hero.secondary') }}</a>
            </div>
          </div>
          <div class="hero-hint" :style="{ opacity: heroP < 0.04 ? 1 : 0 }" aria-hidden="true"><span class="hint-line" />{{ $t('landing2.hero.scroll') }}</div>
          <!-- trip so far, appears once the route starts -->
          <div class="hero-stats glass" :class="{ on: trip.days > 0 }" aria-live="off">
            <div class="text-[12px] text-dim">{{ $t('landing2.hero.sample') }}</div>
            <dl class="flex gap-6 mt-1 tabular-nums">
              <div><dt>{{ $t('landing2.hero.km') }}</dt><dd>{{ trip.km.toLocaleString('id-ID') }}</dd></div>
              <div><dt>{{ $t('landing2.hero.days') }}</dt><dd>{{ trip.days }}</dd></div>
              <div><dt>{{ $t('landing2.hero.islands') }}</dt><dd>{{ trip.islands }}</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <!-- 2. the app assembles in floating panels -->
      <section id="rakit" class="sec" aria-labelledby="rakit-title">
        <div class="inner">
          <p class="eyebrow-n" data-reveal>{{ $t('landing2.app.eyebrow') }}</p>
          <h2 id="rakit-title" class="big" data-reveal>{{ $t('landing2.app.title') }}</h2>
          <p class="lede-n" data-reveal>{{ $t('landing2.app.lede') }}</p>
          <div class="panels">
            <article class="panel glass p-day" data-depth="1.2">
              <header><span class="text-dim">{{ sumba.day[lang] }} · {{ sumba.name }}</span><span class="live"><i />{{ $t('landing2.app.live') }}</span></header>
              <h3>{{ $t('landing2.app.dayTitle') }}</h3>
              <ol>
                <li><span>07.30</span><b>{{ sumba.acts[0]![lang] }}</b><em>40rb</em></li>
                <li class="now"><span>11.00</span><b>Kampung Praijing</b><em>{{ $t('landing2.app.paid') }}</em></li>
                <li><span>16.30</span><b>{{ sumba.acts[1]![lang] }}</b><em>{{ $t('landing2.app.free') }}</em></li>
              </ol>
            </article>
            <article class="panel glass p-budget" data-depth="0.6">
              <span class="text-dim">{{ $t('landing2.app.budget') }}</span>
              <div class="ring" style="--p: 41"><b class="tabular-nums">41%</b></div>
              <div class="tabular-nums text-[14px]"><b class="text-[20px]">Rp 1.240.000</b><span class="text-dim"> / 3jt</span></div>
            </article>
            <article class="panel glass p-split" data-depth="1.6">
              <span class="text-dim">{{ $t('landing2.app.split') }}</span>
              <ul>
                <li><span class="av a">R</span>Ridha → Ahmad<b class="tabular-nums">Rp 40.000</b></li>
                <li><span class="av b">A</span>Aldo → Ahmad<b class="tabular-nums">Rp 130.000</b></li>
              </ul>
              <span class="stamp">{{ $t('landing2.app.settled') }}</span>
            </article>
            <article class="panel glass p-pack" data-depth="0.9">
              <span class="text-dim">{{ $t('landing2.app.packing') }}</span>
              <ul>
                <li class="done"><i />Powerbank</li>
                <li class="done"><i />Sunblock SPF 50</li>
                <li><i />Kotak P3K · <span class="text-dim">{{ $t('landing2.app.bringer') }}</span></li>
              </ul>
            </article>
          </div>
        </div>
      </section>

      <!-- 3. the route, day by day -->
      <section id="jalan" class="sec" aria-labelledby="jalan-title">
        <div class="inner">
          <div class="sec-head">
            <h2 id="jalan-title" class="big" data-reveal>{{ $t('landing2.journey.title') }}</h2>
            <p class="lede-n" data-reveal>{{ $t('landing2.journey.lede') }}</p>
          </div>
          <LandingJourney night />
        </div>
      </section>

      <!-- 4. real routes as cinematic cards -->
      <section v-if="routes.length" class="sec" aria-labelledby="rute-title">
        <div class="inner">
          <div class="sec-head">
            <div>
              <p class="eyebrow-n" data-reveal>{{ $t('landing2.routes.eyebrow') }}</p>
              <h2 id="rute-title" class="big" data-reveal>{{ $t('landing2.routes.title') }}</h2>
            </div>
            <div class="flex gap-2">
              <button type="button" class="round" :aria-label="$t('landing2.routes.prev')" @click="slide(-1)"><i class="i-lucide-arrow-left" /></button>
              <button type="button" class="round" :aria-label="$t('landing2.routes.next')" @click="slide(1)"><i class="i-lucide-arrow-right" /></button>
            </div>
          </div>
        </div>
        <div ref="gallery" class="gallery" tabindex="0" :aria-label="$t('landing2.routes.title')" @keydown.left.prevent="slide(-1)" @keydown.right.prevent="slide(1)">
          <NuxtLink v-for="r in routes" :key="r.id" :to="localePath(`/rute/${routeSlug(r)}`)" class="rcard">
            <img v-if="r.cover" :src="r.cover" alt="" decoding="async">
            <CoreCover v-else :mat="r.mat" :photo-size="0" class="!absolute inset-0" />
            <span class="rcard-shade" aria-hidden="true" />
            <span v-if="r.place" class="rcard-place">{{ r.place }}</span>
            <span class="rcard-body">
              <b>{{ r.name }}</b>
              <span class="tabular-nums">{{ routeLength(r, locale) }} · {{ $t('app.templates.perPerson', { price: rp(routePerPerson(r)) }) }}</span>
            </span>
          </NuxtLink>
          <NuxtLink :to="localePath('/rute')" class="rcard rcard-all"><span>{{ $t('landing2.routes.all') }}</span><i class="i-lucide-arrow-up-right text-[28px]" /></NuxtLink>
        </div>
      </section>

      <!-- 5. what's inside, as a bento -->
      <section class="sec" aria-labelledby="isi-title">
        <div class="inner">
          <h2 id="isi-title" class="big" data-reveal>{{ $t('landing2.bento.title') }}</h2>
          <div class="bento">
            <div v-for="b in BENTO" :key="b.k" class="tile glass" :class="`t-${b.k}`" data-reveal>
              <span class="tile-ico" aria-hidden="true"><i :class="b.icon" /></span>
              <h3>{{ $t(`landing2.bento.${b.k}.t`) }}</h3>
              <p>{{ $t(`landing2.bento.${b.k}.d`) }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- 6. plans -->
      <section id="paket" class="sec" aria-labelledby="paket-title">
        <div class="inner">
          <div class="sec-head">
            <div>
              <p class="eyebrow-n" data-reveal>{{ $t('landing2.plans.eyebrow') }}</p>
              <h2 id="paket-title" class="big" data-reveal>{{ $t('landing2.plans.title') }}</h2>
            </div>
            <div class="seg" role="radiogroup" :aria-label="$t('landing2.plans.period')">
              <button v-for="p in PERIODS" :key="p" type="button" role="radio" :aria-checked="period === p" :class="{ on: period === p }" @click="period = p">{{ $t(`billing.period.${p}`) }}</button>
            </div>
          </div>
          <div class="plans">
            <article v-for="p in PLAN_LIST" :key="p.id" class="plan glass" :class="{ hot: p.id === 'plus' }" data-reveal>
              <span v-if="p.id === 'plus'" class="plan-hot">{{ $t('billing.popular') }}</span>
              <h3>{{ p.name.replace('Kelana ', '') }}</h3>
              <div class="price tabular-nums">{{ rp(p.prices[period]) }}</div>
              <ul><li v-for="f in feats(p)" :key="f"><i class="i-lucide-check" aria-hidden="true" />{{ f }}</li></ul>
              <button type="button" :class="p.id === 'plus' ? 'btn-sun' : 'btn-glass'" :disabled="!!busy" @click="start(p.id, period)">{{ busy === p.id ? $t('billing.opening') : $t('billing.choose') }}</button>
            </article>
          </div>
        </div>
      </section>

      <!-- 7. close -->
      <section class="sec close" aria-labelledby="close-title">
        <div class="inner text-center">
          <h2 id="close-title" class="huge" data-reveal>{{ $t('landing2.close.title') }}</h2>
          <p class="lede-n mx-auto" data-reveal>{{ $t('landing2.close.lede') }}</p>
          <div class="flex justify-center gap-3 mt-8 flex-wrap" data-reveal>
            <NuxtLink :to="appHref" class="btn-sun">{{ $t('landing2.close.cta') }}</NuxtLink>
            <NuxtLink :to="localePath('/demo')" class="btn-glass">{{ $t('landing2.close.demo') }}</NuxtLink>
          </div>
        </div>
      </section>
    </main>

    <footer class="foot">
      <div class="inner flex flex-wrap gap-4 justify-between">
        <span class="brand"><span class="brand-dot" aria-hidden="true" />kelana</span>
        <span class="text-dim">{{ $t('landing2.foot') }}</span>
      </div>
    </footer>
  </div>
</template>

<style>
/* the landing paints the page itself, behind the phone's bars too */
html.landing-night-html, html.landing-night-html body { background: #070a12; }
</style>

<style scoped>
/* Layout: one night sky. A pinned globe hero, then sections floating on it.
   The night palette and Funnel type belong to this page only. */
.night {
  --bg: #070a12; --bg-2: #0d1322; --text: #eef2f8; --dim: #8d9bb3; --line: rgba(255, 255, 255, .1);
  --sun-a: #ff9a3d; --sun-b: #ff3d7a; --sea: #3ee0cf;
  background: var(--bg); color: var(--text); font-family: 'Funnel Sans', 'Plus Jakarta Sans', system-ui, sans-serif; min-height: 100vh; overflow-x: clip;
}
.text-dim { color: var(--dim); }
.inner { max-width: 1200px; margin: 0 auto; padding-left: max(20px, env(safe-area-inset-left, 0px)); padding-right: max(20px, env(safe-area-inset-right, 0px)); }
.glass {
  background: rgba(255, 255, 255, .05); border: 1px solid var(--line);
  backdrop-filter: blur(18px) saturate(1.4); -webkit-backdrop-filter: blur(18px) saturate(1.4);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, .08), 0 30px 60px -40px rgba(0, 0, 0, .9);
}
.btn-sun, .btn-glass {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; height: 48px; padding: 0 22px;
  border-radius: 999px; font-weight: 600; font-size: 16px; transition: transform .2s, box-shadow .2s, background .2s; cursor: pointer;
}
.btn-sun { background: linear-gradient(100deg, var(--sun-a), var(--sun-b)); color: #fff; box-shadow: 0 14px 34px -14px rgba(255, 61, 122, .8); }
.btn-sun:hover { transform: translateY(-1px); box-shadow: 0 18px 40px -14px rgba(255, 61, 122, .95); color: #fff; }
.btn-glass { background: rgba(255, 255, 255, .07); color: var(--text); border: 1px solid var(--line); }
.btn-glass:hover { background: rgba(255, 255, 255, .12); color: var(--text); }
.btn-sm { height: 38px; padding: 0 16px; font-size: 14px; }
button:disabled { opacity: .6; cursor: default; }
:focus-visible { outline: 2px solid var(--sea); outline-offset: 3px; }

/* nav */
.nav-wrap { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 14px); left: 0; right: 0; z-index: 50; display: flex; justify-content: center; padding: 0 12px; pointer-events: none; }
.nav {
  pointer-events: auto; display: flex; align-items: center; gap: 18px; padding: 8px 8px 8px 18px; border-radius: 999px;
  background: rgba(13, 19, 34, .6); border: 1px solid var(--line); backdrop-filter: blur(20px) saturate(1.5); -webkit-backdrop-filter: blur(20px) saturate(1.5);
  font-size: 14px; font-weight: 500; max-width: 100%;
}
.brand { display: inline-flex; align-items: center; gap: 8px; font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-weight: 700; font-size: 19px; letter-spacing: -.02em; color: var(--text); }
.brand-dot { width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg, var(--sun-a), var(--sun-b)); box-shadow: 0 0 14px rgba(255, 106, 77, .8); }
.nav-links { display: flex; gap: 16px; }
.nav-links a, .nav-in { color: #c4cee0; }
.nav-links a:hover, .nav-in:hover { color: #fff; }
.lang { transform: scale(.9); }
@media (max-width: 720px) { .nav-links, .lang { display: none; } .nav { gap: 12px; } }

/* hero */
.hero { position: relative; height: 330vh; }
.hero-stick { position: sticky; top: 0; height: 100vh; height: 100svh; overflow: hidden; }
.hero-shade { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(180deg, rgba(7, 10, 18, .6) 0%, rgba(7, 10, 18, 0) 40%, rgba(7, 10, 18, 0) 74%, rgba(7, 10, 18, .92) 100%); }
.hero-intro { position: absolute; left: 0; right: 0; top: calc(env(safe-area-inset-top, 0px) + 16vh); text-align: center; padding: 0 20px; will-change: transform, opacity; }
.eyebrow-n { font-size: 14px; font-weight: 500; color: var(--sea); letter-spacing: .02em; }
.hero-title { font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-weight: 700; font-size: clamp(44px, 8.4vw, 116px); line-height: .94; letter-spacing: -.045em; margin: 14px auto 0; max-width: 13ch; }
.word-mask { display: inline-block; overflow: hidden; vertical-align: bottom; padding-bottom: .06em; margin-right: .24em; }
.word-mask:last-child { margin-right: 0; }
.word { display: inline-block; }
.word.sun { background: linear-gradient(100deg, var(--sun-a), var(--sun-b)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.hero-lede { font-size: clamp(16px, 1.5vw, 19px); color: #c4cee0; max-width: 46ch; margin: 22px auto 0; line-height: 1.55; }
.hero-cta { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; margin-top: 30px; }
.hero-hint { position: absolute; left: 50%; bottom: 28px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 10px; font-size: 13px; color: var(--dim); transition: opacity .3s; }
.hint-line { width: 1px; height: 40px; background: linear-gradient(var(--sea), transparent); animation: hint 1.8s ease-in-out infinite; transform-origin: top; }
@keyframes hint { 0% { transform: scaleY(0); } 50% { transform: scaleY(1); } 100% { transform: scaleY(1); opacity: 0; } }
.hero-stats { position: absolute; left: max(20px, env(safe-area-inset-left, 0px)); bottom: 28px; border-radius: 20px; padding: 14px 18px; opacity: 0; transform: translateY(12px); transition: opacity .4s, transform .4s; }
.hero-stats.on { opacity: 1; transform: none; }
.hero-stats dt { font-size: 12px; color: var(--dim); }
.hero-stats dd { margin: 0; font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-size: 30px; font-weight: 700; letter-spacing: -.03em; }

/* sections */
.sec { position: relative; padding: 120px 0 40px; }
.sec-head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 18px; margin-bottom: 36px; }
.big { font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-weight: 700; font-size: clamp(34px, 5vw, 68px); line-height: .98; letter-spacing: -.04em; max-width: 16ch; margin-top: 10px; }
.huge { font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-weight: 700; font-size: clamp(56px, 11vw, 160px); line-height: .9; letter-spacing: -.05em; background: linear-gradient(100deg, #fff 30%, var(--sun-a) 70%, var(--sun-b)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.lede-n { font-size: 18px; color: #c4cee0; max-width: 46ch; line-height: 1.55; margin-top: 14px; }

/* floating panels */
#rakit .inner { text-align: center; }
#rakit .big, #rakit .lede-n { margin-left: auto; margin-right: auto; }
.panels { position: relative; height: 640px; margin-top: 40px; }
.panel { position: absolute; border-radius: 26px; padding: 18px 20px; text-align: left; }
.panel header { display: flex; justify-content: space-between; font-size: 13px; }
.panel h3 { font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-size: 24px; font-weight: 700; letter-spacing: -.02em; margin-top: 6px; }
.p-day { left: calc(50% - 220px); top: 40px; width: 440px; z-index: 3; }
.p-day ol { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 4px; }
.p-day li { display: grid; grid-template-columns: 52px 1fr auto; gap: 8px; padding: 10px; border-radius: 12px; font-size: 15px; }
.p-day li span { color: var(--dim); font-variant-numeric: tabular-nums; }
.p-day li em { font-style: normal; color: var(--dim); font-size: 13px; }
.p-day li.now { background: linear-gradient(90deg, rgba(255, 106, 77, .18), rgba(255, 106, 77, 0)); box-shadow: inset 0 0 0 1px rgba(255, 106, 77, .35); }
.live { display: inline-flex; align-items: center; gap: 6px; color: var(--sea); font-weight: 600; }
.live i { width: 7px; height: 7px; border-radius: 50%; background: var(--sea); box-shadow: 0 0 10px var(--sea); animation: blink 1.6s infinite; }
@keyframes blink { 50% { opacity: .35; } }
.p-budget { left: 4%; top: 250px; width: 250px; display: grid; gap: 10px; justify-items: start; z-index: 2; }
.ring { --p: 40; width: 120px; height: 120px; border-radius: 50%; display: grid; place-items: center; position: relative; background: conic-gradient(var(--sun-a) 0, var(--sun-b) calc(var(--p) * 1%), rgba(255, 255, 255, .08) 0); }
.ring::before { content: ''; position: absolute; inset: 12px; border-radius: 50%; background: #121a2c; }
.ring b { position: relative; font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-size: 24px; }
.p-split { right: 3%; top: 200px; width: 300px; z-index: 4; }
.p-split ul, .p-pack ul { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 10px; font-size: 14px; }
.p-split li { display: flex; align-items: center; gap: 10px; }
.p-split li b { margin-left: auto; }
.av { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700; color: #071020; }
.av.a { background: #ffd08a; } .av.b { background: #9ff3e8; }
.stamp { display: inline-block; margin-top: 14px; border: 2px solid var(--sea); color: var(--sea); border-radius: 8px; padding: 2px 10px; font-weight: 700; font-size: 13px; letter-spacing: .08em; transform: rotate(-4deg); }
.p-pack { left: 20%; top: 470px; width: 280px; z-index: 1; }
.p-pack li { display: flex; align-items: center; gap: 10px; }
.p-pack li i { width: 18px; height: 18px; border-radius: 6px; border: 1.5px solid rgba(255, 255, 255, .3); flex: none; }
.p-pack li.done i { background: var(--sea); border-color: var(--sea); box-shadow: inset 0 0 0 3px #0d1322; }
.p-pack li.done { color: var(--dim); text-decoration: line-through; }
@media (max-width: 860px) {
  .panels { height: auto; display: grid; gap: 14px; }
  .panel { position: relative; left: auto; right: auto; top: auto; width: auto; }
}

/* gallery */
.gallery { --edge: max(20px, calc((100vw - 1200px) / 2 + 20px)); display: flex; gap: 16px; overflow-x: auto; scroll-snap-type: x mandatory; scroll-padding-inline: var(--edge); padding: 6px var(--edge) 30px; scrollbar-width: none; }
.gallery::-webkit-scrollbar { display: none; }
.rcard { position: relative; flex: 0 0 min(340px, 78vw); aspect-ratio: 3 / 4; border-radius: 28px; overflow: hidden; scroll-snap-align: start; background: var(--bg-2); color: #fff; transition: transform .5s cubic-bezier(.2, .8, .2, 1); }
.rcard:hover { transform: translateY(-6px); color: #fff; }
.rcard img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; transition: transform 1.2s cubic-bezier(.2, .8, .2, 1); }
.rcard:hover img { transform: scale(1.06); }
.rcard-shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(7, 10, 18, 0) 45%, rgba(7, 10, 18, .9)); }
.rcard-place { position: absolute; left: 14px; top: 14px; max-width: calc(100% - 28px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; padding: 6px 11px; border-radius: 999px; background: rgba(7, 10, 18, .45); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, .18); }
.rcard-body { position: absolute; left: 18px; right: 18px; bottom: 18px; display: grid; gap: 4px; }
.rcard-body b { font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-size: 26px; font-weight: 700; letter-spacing: -.02em; line-height: 1.05; }
.rcard-body span { font-size: 14px; color: #d4dceb; }
.rcard-all { display: flex; flex-direction: column; justify-content: space-between; padding: 22px; background: linear-gradient(140deg, rgba(255, 154, 61, .25), rgba(255, 61, 122, .25)); border: 1px solid var(--line); font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-size: 30px; font-weight: 700; letter-spacing: -.03em; }
.round { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; border: 1px solid var(--line); background: rgba(255, 255, 255, .05); color: var(--text); font-size: 18px; }
.round:hover { background: rgba(255, 255, 255, .12); }

/* bento */
.bento { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); grid-auto-flow: dense; gap: 14px; margin-top: 36px; }
.tile { border-radius: 26px; padding: 22px; min-height: 190px; display: flex; flex-direction: column; gap: 8px; position: relative; overflow: hidden; }
.tile h3 { font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-size: 22px; font-weight: 700; letter-spacing: -.02em; margin-top: auto; }
.tile p { color: #b9c4d6; font-size: 15px; line-height: 1.5; }
.tile-ico { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; font-size: 20px; background: rgba(255, 255, 255, .07); border: 1px solid var(--line); transition: transform .4s cubic-bezier(.2, 1.4, .4, 1); }
.tile:hover .tile-ico { transform: rotate(-8deg) scale(1.08); }
.t-days { grid-column: span 2; background: radial-gradient(120% 120% at 100% 0%, rgba(62, 224, 207, .18), transparent 55%), rgba(255, 255, 255, .05); }
.t-split { grid-row: span 2; background: radial-gradient(120% 90% at 0% 100%, rgba(255, 61, 122, .22), transparent 60%), rgba(255, 255, 255, .05); }
.t-offline { grid-column: span 2; }
@media (max-width: 860px) { .bento { grid-template-columns: minmax(0, 1fr); } .t-days, .t-offline { grid-column: auto; } .t-split { grid-row: auto; } }

/* plans */
.seg { display: inline-flex; gap: 4px; padding: 4px; border-radius: 999px; background: rgba(255, 255, 255, .06); border: 1px solid var(--line); }
.seg button { padding: 8px 14px; border-radius: 999px; color: #c4cee0; font-size: 14px; font-weight: 500; }
.seg button.on { background: #fff; color: #070a12; }
.plans { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.plan { border-radius: 26px; padding: 24px; display: flex; flex-direction: column; gap: 14px; position: relative; }
.plan.hot { border-color: rgba(255, 106, 77, .55); background: linear-gradient(160deg, rgba(255, 154, 61, .14), rgba(255, 61, 122, .08) 60%), rgba(255, 255, 255, .05); }
.plan-hot { position: absolute; right: 18px; top: 18px; font-size: 12px; font-weight: 600; color: #ffb38a; }
.plan h3 { font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-size: 24px; font-weight: 700; }
.price { font-family: 'Funnel Display', 'Bricolage Grotesque', system-ui, sans-serif; font-size: 40px; font-weight: 700; letter-spacing: -.03em; }
.plan ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; font-size: 15px; color: #c4cee0; flex: 1; }
.plan li { display: flex; gap: 8px; align-items: flex-start; }
.plan li i { color: var(--sea); margin-top: 4px; flex: none; }
@media (max-width: 860px) { .plans { grid-template-columns: minmax(0, 1fr); } }

/* close */
.close { padding: 160px 0 140px; background: radial-gradient(60% 60% at 50% 100%, rgba(255, 106, 77, .2), transparent 70%); }
.foot { border-top: 1px solid var(--line); padding: 28px 0 calc(28px + env(safe-area-inset-bottom, 0px)); font-size: 14px; }

@media (prefers-reduced-motion: reduce) {
  .hint-line, .live i { animation: none; }
  .rcard, .rcard img, .tile-ico { transition: none; }
}
</style>
