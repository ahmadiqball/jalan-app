<script setup lang="ts">
import { CONTACT_EMAIL } from '#shared/utils/legal'
import { vPop } from '~/utils/v-pop'

/**
 * Tentang Kelana, told as a trip: a ticket from "Ide" to "Pulang", then three
 * stops down a dotted route (why Kelana exists, what it does, what we stand by),
 * each beside a sticky note or a polaroid, ending at the contact card.
 * Only claims that are true of the product.
 */
definePageMeta({ public: true })
const { t } = useI18n()
const localePath = useLocalePath()
const session = useSessionStore()
useHead({ title: () => t('about.title') + ' · Kelana' })

const DOES = [
  { key: 'plan', icon: 'i-lucide-calendar-days', bg: '#CFE7F0' },
  { key: 'money', icon: 'i-lucide-receipt', bg: '#FCE7B0' },
  { key: 'pack', icon: 'i-lucide-luggage', bg: '#DCD3F0' },
  { key: 'guides', icon: 'i-lucide-compass', bg: '#CFE9E2' },
] as const
const PROMISES = ['noAds', 'yours', 'offline', 'clear'] as const
const FACTS = ['who', 'bag', 'signal'] as const
const start = computed(() => localePath(session.authed ? '/beranda' : '/masuk'))
</script>

<template>
  <div class="flex-1 flex flex-col">
    <!-- the ticket: from the first idea to the ride home -->
    <section class="ab-hero" aria-labelledby="ab-h1">
      <div class="ab-hero-in">
        <div>
          <p class="ab-kicker">{{ $t('about.kicker') }}</p>
          <h1 id="ab-h1" class="font-display">{{ $t('about.h1') }}</h1>
          <p class="ab-lead">{{ $t('about.lead') }}</p>
        </div>
        <div class="ab-ticket" role="img" :aria-label="$t('about.ticket.aria')">
          <div class="ab-t-top"><span>{{ $t('about.ticket.brand') }}</span><span>{{ $t('about.ticket.class') }}</span></div>
          <div class="ab-t-route"><b>{{ $t('about.ticket.from') }}</b><i /><b>{{ $t('about.ticket.to') }}</b></div>
          <div class="ab-t-facts">
            <div v-for="f in FACTS" :key="f"><span>{{ $t(`about.ticket.${f}L`) }}</span>{{ $t(`about.ticket.${f}`) }}</div>
          </div>
        </div>
      </div>
    </section>

    <!-- the route: three stops -->
    <div class="ab-route">
      <section class="ab-stop" aria-labelledby="ab-s1">
        <div class="ab-card">
          <p class="ab-lbl">{{ $t('about.stop', { n: 1 }) }}</p>
          <h2 id="ab-s1" class="font-display">{{ $t('about.whyT') }}</h2>
          <p>{{ $t('about.why1') }}</p>
          <p>{{ $t('about.why2') }}</p>
        </div>
        <span class="ab-dot" aria-hidden="true">1</span>
        <div class="ab-side">
          <div v-pop class="ab-note lx-tape" style="--r:-2deg; --tape:#9ED3E6">
            <p class="font-800 text-ink">{{ $t('about.noteT') }}</p>
            <p>{{ $t('about.noteB') }}</p>
          </div>
        </div>
      </section>

      <section class="ab-stop is-flip" aria-labelledby="ab-s2">
        <div class="ab-card">
          <p class="ab-lbl">{{ $t('about.stop', { n: 2 }) }}</p>
          <h2 id="ab-s2" class="font-display">{{ $t('about.doesT') }}</h2>
          <ul class="ab-does">
            <li v-for="d in DOES" :key="d.key" :style="{ background: d.bg }">
              <i :class="d.icon" class="text-[18px] text-ink" aria-hidden="true" />
              <span><b>{{ $t(`about.does.${d.key}T`) }}</b>{{ $t(`about.does.${d.key}B`) }}</span>
            </li>
          </ul>
          <p class="mt-3">{{ $t('about.doesMore') }}</p>
        </div>
        <span class="ab-dot" aria-hidden="true">2</span>
        <div class="ab-side">
          <figure v-pop class="ab-pol lx-pin" style="--r:-4deg; --d:120ms">
            <img src="/img/cover-ubud.png" alt="" width="640" height="480" loading="lazy">
            <figcaption>{{ $t('about.pol1') }}</figcaption>
          </figure>
        </div>
      </section>

      <section class="ab-stop" aria-labelledby="ab-s3">
        <div class="ab-card">
          <p class="ab-lbl">{{ $t('about.stop', { n: 3 }) }}</p>
          <h2 id="ab-s3" class="font-display">{{ $t('about.promiseT') }}</h2>
          <ul class="ab-prom">
            <li v-for="p in PROMISES" :key="p">
              <span class="ab-check" aria-hidden="true"><i class="i-lucide-check" /></span>
              <span><b>{{ $t(`about.promise.${p}T`) }}</b> {{ $t(`about.promise.${p}B`) }}</span>
            </li>
          </ul>
          <i18n-t keypath="about.promiseMore" tag="p" class="mt-3 text-[14px]" scope="global">
            <template #privacy><NuxtLink :to="localePath('/privasi')" class="ab-link">{{ $t('legal.privacy') }}</NuxtLink></template>
            <template #terms><NuxtLink :to="localePath('/syarat')" class="ab-link">{{ $t('legal.terms') }}</NuxtLink></template>
          </i18n-t>
        </div>
        <span class="ab-dot" aria-hidden="true">3</span>
        <div class="ab-side">
          <figure v-pop class="ab-pol lx-tape" style="--r:4deg; --d:120ms; --tape:#F6C453">
            <img src="/img/cover-sumba.png" alt="" width="640" height="480" loading="lazy">
            <figcaption>{{ $t('about.pol2') }}</figcaption>
          </figure>
        </div>
      </section>
    </div>

    <!-- the last stop: talk to us -->
    <section class="ab-finish" aria-labelledby="ab-end">
      <span class="ab-flag" aria-hidden="true"><i class="i-lucide-flag" /></span>
      <div class="ab-dest">
        <div class="min-w-0">
          <p class="ab-lbl ab-lbl-gold">{{ $t('about.endL') }}</p>
          <h2 id="ab-end" class="font-display">{{ $t('about.endT') }}</h2>
          <p class="text-[#CFE3E1] mt-2">{{ $t('about.endB') }}</p>
          <a :href="`mailto:${CONTACT_EMAIL}`" class="ab-mail"><i class="i-lucide-mail text-[17px]" aria-hidden="true" />{{ CONTACT_EMAIL }}</a>
        </div>
        <div class="ab-cta">
          <NuxtLink :to="start" class="btn-primary inline-flex justify-center">{{ $t('landing.nav.tryFree') }}</NuxtLink>
          <NuxtLink :to="localePath('/panduan')" class="ab-ghost">{{ $t('about.readGuide') }}</NuxtLink>
        </div>
      </div>
    </section>

    <LayoutSiteFooter class="mt-auto" />
  </div>
</template>

<style scoped>
/* hero: a dark teal sea with a cream shore curving in at the bottom */
.ab-hero { position: relative; overflow: hidden; background: #0E5E64; color: #fff; padding: calc(var(--topbar-h) + 64px) 24px 130px; margin-top: calc(-1 * var(--topbar-h)); }
/* the floating menu pill sits over the sea, like the landing's over its sky */
.ab-hero::after { content: ''; position: absolute; left: -5%; right: -5%; bottom: -2px; height: 86px; background: #FBFAF5; border-radius: 50% 50% 0 0 / 100% 100% 0 0; }
.ab-hero-in { position: relative; z-index: 1; max-width: 1100px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, .9fr); gap: 48px; align-items: center; }
.ab-kicker { font-size: 12.5px; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: #F6C453; }
.ab-hero h1 { font-size: clamp(34px, 5vw, 58px); font-weight: 700; line-height: 1.05; letter-spacing: -.02em; margin: 14px 0 18px; }
.ab-lead { font-size: 18px; line-height: 1.6; color: #CFE3E1; max-width: 560px; }

.ab-ticket { background: #FFFDF8; color: #10262B; border-radius: 16px; padding: 22px 26px; rotate: 3deg; box-shadow: 0 30px 50px -26px rgba(0, 0, 0, .65); }
.ab-t-top { display: flex; justify-content: space-between; gap: 12px; font-size: 11.5px; font-weight: 800; letter-spacing: .14em; color: #0E6E76; text-transform: uppercase; }
.ab-t-route { display: flex; align-items: center; gap: 12px; margin: 14px 0 16px; }
.ab-t-route b { font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 28px; font-weight: 700; }
.ab-t-route i { flex: 1; border-top: 3px dotted #B8521F; }
.ab-t-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; padding-top: 14px; border-top: 2px dashed #E0D8C6; font-size: 13.5px; font-weight: 600; }
.ab-t-facts span { display: block; font-size: 11px; font-weight: 800; letter-spacing: .12em; color: #6E7F82; text-transform: uppercase; }

/* the route: a dotted line down the middle, stops alternate sides */
.ab-route { position: relative; max-width: 1060px; width: 100%; margin: 0 auto; padding: 56px 24px 24px; }
.ab-route::before { content: ''; position: absolute; left: 50%; top: 20px; bottom: 60px; border-left: 4px dotted #B8521F; margin-left: -2px; }
.ab-stop { display: grid; grid-template-columns: minmax(0, 1fr) 90px minmax(0, 1fr); align-items: center; margin-bottom: 72px; }
.ab-stop.is-flip .ab-card { order: 3; }
.ab-stop.is-flip .ab-side { order: 1; }
.ab-stop.is-flip .ab-dot { order: 2; }
.ab-dot { position: relative; z-index: 1; width: 56px; height: 56px; margin: 0 auto; border-radius: 50%; display: grid; place-items: center; background: #B8521F; color: #fff; font-size: 22px; font-weight: 800; box-shadow: 0 0 0 7px #FBFAF5, 0 10px 20px -8px rgba(16, 38, 43, .6); }
.ab-card { background: #fff; border-radius: 18px; padding: 26px 28px; box-shadow: 0 1px 2px rgba(16, 38, 43, .06), 0 22px 36px -26px rgba(16, 38, 43, .6); font-size: 15.5px; line-height: 1.65; color: var(--ink-2); }
.ab-card h2 { font-size: clamp(24px, 3vw, 30px); font-weight: 700; line-height: 1.15; letter-spacing: -.01em; color: var(--ink); margin-bottom: 10px; }
.ab-card > p + p { margin-top: 10px; }
.ab-lbl { font-size: 11.5px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: #B8521F; margin-bottom: 6px; }
.ab-lbl-gold { color: #F6C453; }
.ab-side { display: flex; justify-content: center; }

.ab-note { position: relative; max-width: 320px; padding: 24px 24px 20px; background: #FCE7B0; border-radius: 4px; rotate: var(--r); box-shadow: 0 18px 28px -20px rgba(16, 38, 43, .55); font-size: 15px; line-height: 1.55; color: var(--ink-2); }
.ab-note p + p { margin-top: 6px; }
.ab-pol { position: relative; width: 270px; background: #fff; padding: 10px 10px 14px; border-radius: 6px; rotate: var(--r); box-shadow: 0 22px 36px -22px rgba(16, 38, 43, .7); }
.ab-pol img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 3px; }
.ab-pol figcaption { margin-top: 8px; text-align: center; font-size: 13.5px; font-weight: 700; color: var(--ink-2); }

.ab-does { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 4px; }
.ab-does li { display: flex; gap: 10px; align-items: flex-start; padding: 12px 14px; border-radius: 12px; font-size: 13.5px; line-height: 1.4; color: var(--ink-2); }
.ab-does li i { margin-top: 1px; flex: none; }
.ab-does b { display: block; font-size: 15px; color: var(--ink); margin-bottom: 2px; }
.ab-prom { display: flex; flex-direction: column; gap: 12px; margin-top: 4px; }
.ab-prom li { display: flex; gap: 12px; align-items: flex-start; font-size: 15px; line-height: 1.55; }
.ab-check { flex: none; width: 24px; height: 24px; margin-top: 1px; border-radius: 50%; display: grid; place-items: center; background: #DCF2EC; color: #0E6E76; font-size: 14px; }
.ab-prom b { color: var(--ink); }
.ab-link { color: #0E6E76; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }

.ab-finish { max-width: 920px; width: 100%; margin: 0 auto 96px; padding: 0 24px; }
.ab-flag { position: relative; z-index: 1; width: 56px; height: 56px; margin: 0 auto -28px; border-radius: 50%; display: grid; place-items: center; background: #F6C453; color: #10262B; font-size: 24px; box-shadow: 0 0 0 7px #FBFAF5; }
.ab-dest { position: relative; overflow: hidden; display: flex; flex-wrap: wrap; gap: 24px 36px; align-items: center; justify-content: space-between; padding: 44px 44px 38px; border-radius: 22px; background: #10262B; color: #fff; }
.ab-dest::after { content: ''; position: absolute; right: -20px; bottom: -24px; width: 230px; height: 190px; background: url(/img/teal-palms.svg) no-repeat bottom right / contain; opacity: .35; pointer-events: none; }
.ab-dest > div:first-child { flex: 1 1 380px; }
.ab-dest h2 { font-size: clamp(26px, 3.4vw, 34px); font-weight: 700; line-height: 1.15; letter-spacing: -.01em; }
.ab-mail { display: inline-flex; align-items: center; gap: 8px; margin-top: 14px; font-weight: 700; color: #F6C453; text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere; }
.ab-mail:hover { color: #FFD97A; }
.ab-cta { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 10px; flex: 0 1 220px; }
.ab-ghost { display: inline-flex; justify-content: center; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 12px; font-weight: 700; color: #fff; box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, .55); text-decoration: none; }
.ab-ghost:hover { background: rgba(255, 255, 255, .08); color: #fff; }
.ab-ghost:focus-visible, .ab-mail:focus-visible, .ab-link:focus-visible { outline: 2px solid #F6C453; outline-offset: 2px; }

/* tablet and phone: the route runs down the left edge, the art follows each card */
@media (max-width: 860px) {
  .ab-hero { padding: calc(var(--topbar-h) + 40px) 20px 110px; }
  .ab-hero-in { grid-template-columns: minmax(0, 1fr); gap: 36px; }
  .ab-ticket { rotate: 1.5deg; max-width: 480px; }
  .ab-route { padding: 40px 20px 8px; }
  .ab-route::before { left: 43px; }
  .ab-stop, .ab-stop.is-flip { grid-template-columns: 46px minmax(0, 1fr); grid-template-areas: 'dot card' '. side'; column-gap: 14px; row-gap: 26px; margin-bottom: 52px; }
  .ab-stop .ab-dot, .ab-stop.is-flip .ab-dot { grid-area: dot; order: 0; align-self: start; width: 46px; height: 46px; font-size: 19px; margin: 0; }
  .ab-stop .ab-card, .ab-stop.is-flip .ab-card { grid-area: card; order: 0; }
  .ab-stop .ab-side, .ab-stop.is-flip .ab-side { grid-area: side; order: 0; }
  .ab-pol { width: 230px; }
}
@media (max-width: 520px) {
  .ab-hero h1 { font-size: 34px; }
  .ab-lead { font-size: 16.5px; }
  .ab-t-route b { font-size: 23px; }
  .ab-t-facts { font-size: 12.5px; }
  .ab-card { padding: 22px 20px; }
  .ab-does { grid-template-columns: minmax(0, 1fr); }
  .ab-dest { padding: 38px 22px 26px; }
  .ab-cta { flex-basis: 100%; }
}
@media (prefers-reduced-motion: reduce) { .ab-pol, .ab-note { transition: none; } }
</style>
