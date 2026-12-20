<script setup lang="ts">
import { PLAN_LIST } from '#shared/utils/plans'
import { TRIP_TABS } from '~/utils/trip-tabs'
import { rp } from '~/utils/format'

/**
 * Panduan: a reference page laid out like documentation. A side menu lists every
 * section and sub-section and follows the scroll; on phones it folds into a
 * "Daftar isi" box at the top. Content is one readable column.
 */
definePageMeta({ public: true })
const { t } = useI18n()
const localePath = useLocalePath()
useHead({ title: () => t('guide.title') + ' · Kelana' })

const PAGES = [
  { key: 'home', name: () => t('nav.home'), to: '/beranda', icon: 'i-lucide-house' },
  { key: 'guides', name: () => t('nav.guides'), to: '/kurasi', icon: 'i-lucide-compass' },
  { key: 'templates', name: () => t('nav.templates'), to: '/rute', icon: 'i-lucide-route' },
  { key: 'saved', name: () => t('guide.pages.savedName'), to: '/tersimpan', icon: 'i-lucide-bookmark' },
  { key: 'archive', name: () => t('nav.archive'), to: '/arsip', icon: 'i-lucide-archive' },
  { key: 'subscription', name: () => t('menu.subscription'), to: '/langganan/saya', icon: 'i-lucide-crown' },
]
const FAQ = [1, 2, 3, 4, 5] as const
const ROLES = ['owner', 'editor', 'viewer'] as const

/** The menu: every h2 and h3 on the page, in order. */
const toc = computed(() => [
  { id: 'start', label: t('guide.s.start'), kids: [
    { id: 'start-signin', label: t('guide.start.signinT') },
    { id: 'start-plan', label: t('guide.start.planT') },
    { id: 'start-first', label: t('guide.start.firstT') },
  ] },
  { id: 'trip', label: t('guide.s.trip'), kids: TRIP_TABS.map((x) => ({ id: `trip-${x.key}`, label: t(`tabs.${x.key}`) })) },
  { id: 'together', label: t('guide.s.together'), kids: [
    { id: 'together-roles', label: t('guide.together.rolesT') },
    { id: 'together-invite', label: t('guide.together.inviteT') },
    { id: 'together-share', label: t('guide.together.shareT') },
    { id: 'together-split', label: t('guide.together.splitT') },
    { id: 'together-presence', label: t('guide.together.presenceT') },
  ] },
  { id: 'pages', label: t('guide.s.pages'), kids: PAGES.map((p) => ({ id: `pages-${p.key}`, label: p.name() })) },
  { id: 'plans', label: t('guide.s.plans'), kids: [
    { id: 'plans-compare', label: t('guide.plans.compareT') },
    { id: 'plans-rules', label: t('guide.plans.rulesT') },
  ] },
  { id: 'faq', label: t('guide.s.faq'), kids: FAQ.map((n) => ({ id: `faq-${n}`, label: t(`guide.faq.q${n}`) })) },
])

/* ---- scroll spy: the last heading that has passed under the top bar ---- */
const active = ref('start')
const activeSection = computed(() => toc.value.find((s) => s.id === active.value || s.kids.some((k) => k.id === active.value))?.id)
let heads: HTMLElement[] = []
function spy() {
  let cur = heads[0]?.id || 'start'
  for (const h of heads) {
    if (h.getBoundingClientRect().top < 140) cur = h.id
    else break
  }
  // at the very bottom the last short sections can't reach the top: pick the last one
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 && heads.length) cur = heads[heads.length - 1]!.id
  active.value = cur
}
onMounted(() => {
  heads = [...document.querySelectorAll<HTMLElement>('.doc [data-spy]')]
  spy()
  window.addEventListener('scroll', spy, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', spy))

const phoneToc = ref<HTMLDetailsElement | null>(null)
const closePhoneToc = () => { if (phoneToc.value) phoneToc.value.open = false }

/* first sign-in of a new account lands here with ?welcome=1 */
const route = useRoute()
const session = useSessionStore()
const welcome = computed(() => route.query.welcome === '1' && session.authed)
const firstName = computed(() => session.name.trim().split(/\s+/)[0] || '')

const num = (n: number | null) => (n == null ? t('guide.plans.unlimited') : String(n))
</script>

<template>
  <div class="flex-1 flex flex-col">
  <div class="w-full max-w-[1160px] mx-auto p-[30px_16px_80px] md:p-[34px_32px_96px]">
    <header class="app-sky pb-6">
      <h1 class="font-display text-[32px] sm:text-[42px] font-700 leading-[1.08] tracking-[-.02em]">{{ $t('guide.title') }}</h1>
      <p class="text-[16px] text-ink-2 mt-2 max-w-[560px]">{{ $t('guide.sub') }}</p>
    </header>

    <ClientOnly>
      <aside v-if="welcome" class="doc-welcome" role="status">
        <i class="i-lucide-signpost doc-welcome-ic" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="font-display text-[20px] font-700 text-ink leading-[1.25]">{{ firstName ? $t('guide.welcomeT', { name: firstName }) : $t('guide.welcomeTAnon') }}</p>
          <p class="text-[15px] text-ink-2 mt-1 leading-[1.6]">{{ $t('guide.welcomeB') }}</p>
        </div>
        <NuxtLink :to="localePath('/beranda')" class="btn-primary inline-flex shrink-0">{{ $t('guide.welcomeCta') }}</NuxtLink>
      </aside>
    </ClientOnly>

    <div class="doc-grid">
      <!-- side menu (laptop) -->
      <nav class="doc-nav" :aria-label="$t('guide.toc')">
        <p class="doc-nav-h">{{ $t('guide.toc') }}</p>
        <ol>
          <li v-for="s in toc" :key="s.id">
            <a :href="`#${s.id}`" class="doc-nav-s" :class="{ on: activeSection === s.id }" :aria-current="active === s.id ? 'location' : undefined">{{ s.label }}</a>
            <ol v-if="activeSection === s.id" class="doc-nav-kids">
              <li v-for="k in s.kids" :key="k.id">
                <a :href="`#${k.id}`" class="doc-nav-k" :class="{ on: active === k.id }" :aria-current="active === k.id ? 'location' : undefined">{{ k.label }}</a>
              </li>
            </ol>
          </li>
        </ol>
      </nav>

      <article class="doc">
        <!-- contents (phone) -->
        <details ref="phoneToc" class="doc-toc-phone">
          <summary><i class="i-lucide-list text-[17px]" aria-hidden="true" /> {{ $t('guide.toc') }} <i class="i-lucide-chevron-down ml-auto text-[17px] doc-chev" aria-hidden="true" /></summary>
          <ol>
            <li v-for="s in toc" :key="s.id">
              <a :href="`#${s.id}`" class="font-700" @click="closePhoneToc">{{ s.label }}</a>
              <ol>
                <li v-for="k in s.kids" :key="k.id"><a :href="`#${k.id}`" @click="closePhoneToc">{{ k.label }}</a></li>
              </ol>
            </li>
          </ol>
        </details>

        <!-- 1. getting started -->
        <section aria-labelledby="start">
          <h2 id="start" data-spy>{{ $t('guide.s.start') }}</h2>
          <h3 id="start-signin" data-spy>{{ $t('guide.start.signinT') }}</h3>
          <p>{{ $t('guide.start.signinB') }}</p>
          <h3 id="start-plan" data-spy>{{ $t('guide.start.planT') }}</h3>
          <i18n-t keypath="guide.start.planB" tag="p" scope="global">
            <template #link><a href="#plans">{{ $t('guide.start.planLink') }}</a></template>
          </i18n-t>
          <h3 id="start-first" data-spy>{{ $t('guide.start.firstT') }}</h3>
          <ol class="doc-steps">
            <li v-for="n in 4" :key="n">{{ $t(`guide.start.first${n}`) }}</li>
          </ol>
          <p class="doc-tip"><i class="i-lucide-lightbulb" aria-hidden="true" /> <span>{{ $t('guide.start.firstAlt') }}</span></p>
        </section>

        <!-- 2. inside a trip -->
        <section aria-labelledby="trip">
          <h2 id="trip" data-spy>{{ $t('guide.s.trip') }}</h2>
          <p>{{ $t('guide.trip.intro') }}</p>
          <template v-for="x in TRIP_TABS" :key="x.key">
            <h3 :id="`trip-${x.key}`" data-spy class="doc-tabh" :style="{ '--mark': x.mark }">
              <span class="doc-tabchip" aria-hidden="true"><i :class="x.icon" /></span>{{ $t(`tabs.${x.key}`) }}
            </h3>
            <p>{{ $t(`guide.trip.${x.key}`) }}</p>
          </template>
        </section>

        <!-- 3. with friends -->
        <section aria-labelledby="together">
          <h2 id="together" data-spy>{{ $t('guide.s.together') }}</h2>
          <h3 id="together-roles" data-spy>{{ $t('guide.together.rolesT') }}</h3>
          <p>{{ $t('guide.together.rolesB') }}</p>
          <table class="doc-table">
            <thead><tr><th scope="col">{{ $t('guide.together.colRole') }}</th><th scope="col">{{ $t('guide.together.colCan') }}</th></tr></thead>
            <tbody>
              <tr v-for="r in ROLES" :key="r">
                <th scope="row">{{ $t(`guide.together.${r}`) }}</th>
                <td>{{ $t(`guide.together.${r}B`) }}</td>
              </tr>
            </tbody>
          </table>

          <h3 id="together-invite" data-spy>{{ $t('guide.together.inviteT') }}</h3>
          <ol class="doc-steps">
            <li v-for="n in 4" :key="n">{{ $t(`guide.together.invite${n}`) }}</li>
          </ol>
          <p class="doc-tip"><i class="i-lucide-info" aria-hidden="true" /> <span>{{ $t('guide.together.inviteNote') }}</span></p>

          <h3 id="together-share" data-spy>{{ $t('guide.together.shareT') }}</h3>
          <p>{{ $t('guide.together.shareB') }}</p>

          <h3 id="together-split" data-spy>{{ $t('guide.together.splitT') }}</h3>
          <ol class="doc-steps">
            <li v-for="n in 5" :key="n">{{ $t(`guide.together.split${n}`) }}</li>
          </ol>
          <p class="doc-tip"><i class="i-lucide-info" aria-hidden="true" /> <span>{{ $t('guide.together.splitNote') }}</span></p>

          <h3 id="together-presence" data-spy>{{ $t('guide.together.presenceT') }}</h3>
          <p>{{ $t('guide.together.presenceB') }}</p>
        </section>

        <!-- 4. other pages -->
        <section aria-labelledby="pages">
          <h2 id="pages" data-spy>{{ $t('guide.s.pages') }}</h2>
          <template v-for="p in PAGES" :key="p.key">
            <h3 :id="`pages-${p.key}`" data-spy class="doc-pageh"><i :class="p.icon" aria-hidden="true" />{{ p.name() }}</h3>
            <p>
              {{ $t(`guide.pages.${p.key}`) }}
              <NuxtLink :to="localePath(p.to)" class="doc-more">{{ $t('guide.pages.open', { name: p.name() }) }} →</NuxtLink>
            </p>
          </template>
        </section>

        <!-- 5. plans -->
        <section aria-labelledby="plans">
          <h2 id="plans" data-spy>{{ $t('guide.s.plans') }}</h2>
          <h3 id="plans-compare" data-spy>{{ $t('guide.plans.compareT') }}</h3>
          <div class="doc-table-wrap">
            <table class="doc-table doc-plans">
              <thead>
                <tr>
                  <td />
                  <th v-for="p in PLAN_LIST" :key="p.id" scope="col">{{ p.name.replace('Kelana ', '') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr><th scope="row">{{ $t('guide.plans.price') }}</th><td v-for="p in PLAN_LIST" :key="p.id" class="money">{{ rp(p.prices['1m']) }}</td></tr>
                <tr><th scope="row">{{ $t('guide.plans.trips') }}</th><td v-for="p in PLAN_LIST" :key="p.id" class="money">{{ num(p.maxTrips) }}</td></tr>
                <tr><th scope="row">{{ $t('guide.plans.members') }}</th><td v-for="p in PLAN_LIST" :key="p.id" class="money">{{ num(p.maxMembers) }}</td></tr>
                <tr><th scope="row">{{ $t('guide.plans.versions') }}</th><td v-for="p in PLAN_LIST" :key="p.id">{{ num(p.maxBudgetVersions) }}</td></tr>
                <tr><th scope="row">{{ $t('guide.plans.guides') }}</th><td v-for="p in PLAN_LIST" :key="p.id">{{ p.guides ? $t('guide.plans.full') : $t('guide.plans.public') }}</td></tr>
              </tbody>
            </table>
          </div>
          <h3 id="plans-rules" data-spy>{{ $t('guide.plans.rulesT') }}</h3>
          <ul class="doc-list">
            <li v-for="n in 5" :key="n">{{ $t(`guide.plans.r${n}`) }}</li>
          </ul>
          <p><NuxtLink :to="localePath('/langganan')" class="btn-primary inline-flex">{{ $t('guide.plans.cta') }}</NuxtLink></p>
        </section>

        <!-- 6. questions -->
        <section aria-labelledby="faq">
          <h2 id="faq" data-spy>{{ $t('guide.s.faq') }}</h2>
          <template v-for="n in FAQ" :key="n">
            <h3 :id="`faq-${n}`" data-spy>{{ $t(`guide.faq.q${n}`) }}</h3>
            <p>{{ $t(`guide.faq.a${n}`) }}</p>
          </template>
        </section>
      </article>
    </div>
  </div>
  <LayoutSiteFooter class="mt-auto" />
  </div>
</template>

<style scoped>
.doc-welcome { display: flex; align-items: center; gap: 16px; margin-bottom: 32px; padding: 18px 20px; background: #FFF8E6; border-radius: 14px; box-shadow: 0 1px 2px rgba(16, 38, 43, .08), 0 10px 22px -16px rgba(16, 38, 43, .35); }
.doc-welcome-ic { font-size: 28px; color: #B8521F; flex: none; }
@media (max-width: 640px) { .doc-welcome { flex-direction: column; align-items: flex-start; } }
.doc-grid { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 48px; align-items: start; }

/* side menu */
.doc-nav { position: sticky; top: 92px; max-height: calc(100vh - 110px); overflow-y: auto; padding: 4px 4px 16px 0; }
.doc-nav-h { font-size: 12px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); margin: 0 0 8px 12px; }
.doc-nav ol { display: flex; flex-direction: column; gap: 2px; }
.doc-nav-s { display: block; padding: 8px 12px; border-radius: 9px; font-size: 14.5px; font-weight: 600; color: var(--ink-2); text-decoration: none; }
.doc-nav-s:hover { background: rgba(16, 38, 43, .05); }
.doc-nav-s.on { color: var(--ink); font-weight: 800; }
.doc-nav-kids { margin: 2px 0 8px 12px; padding-left: 10px; border-left: 2px solid var(--sand-line-2); }
.doc-nav-k { display: block; padding: 5px 10px; font-size: 13.5px; color: var(--ink-2); text-decoration: none; line-height: 1.35; margin-left: -12px; border-left: 2px solid transparent; border-radius: 0 7px 7px 0; }
.doc-nav-k:hover { background: rgba(16, 38, 43, .04); }
.doc-nav-k.on { color: #0E6E76; font-weight: 700; border-left-color: #0E6E76; }
.doc-nav a:focus-visible, .doc a:focus-visible, .doc-toc-phone summary:focus-visible { outline: 2px solid #0E6E76; outline-offset: 2px; }

/* the article */
.doc { max-width: 720px; min-width: 0; font-size: 15.5px; line-height: 1.7; color: var(--ink-2); }
.doc section + section { margin-top: 48px; padding-top: 40px; border-top: 1px solid var(--sand-line-2); }
.doc h2 { font-family: var(--font-display, inherit); font-size: clamp(25px, 3.4vw, 30px); font-weight: 700; letter-spacing: -.01em; color: var(--ink); line-height: 1.2; margin-bottom: 12px; scroll-margin-top: 96px; }
.doc h3 { font-size: 18px; font-weight: 700; color: var(--ink); line-height: 1.35; margin: 28px 0 6px; scroll-margin-top: 96px; }
.doc h2 + h3 { margin-top: 16px; }
.doc p { margin: 0 0 10px; }
.doc p a:not([class]) { color: #0E6E76; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }

.doc-steps { counter-reset: step; display: flex; flex-direction: column; gap: 10px; margin: 6px 0 14px; }
.doc-steps li { counter-increment: step; position: relative; padding-left: 40px; min-height: 28px; }
.doc-steps li::before { content: counter(step); position: absolute; left: 0; top: 0; width: 28px; height: 28px; border-radius: 999px; display: grid; place-items: center; background: #E6F2F0; color: #0E6E76; font-weight: 800; font-size: 14px; line-height: 1; }
.doc-list { display: flex; flex-direction: column; gap: 8px; margin: 6px 0 16px; padding-left: 20px; list-style: disc; }
.doc-list li::marker { color: #0E6E76; }
.doc-tip { display: flex; gap: 10px; padding: 12px 14px; background: #FFF8E6; border-radius: 10px; font-size: 14.5px; line-height: 1.6; }
.doc-tip i { flex: none; margin-top: 4px; color: #B8521F; font-size: 16px; }

.doc-tabh { display: flex; align-items: center; gap: 10px; }
.doc-tabchip { width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; background: color-mix(in srgb, var(--mark) 28%, #fff); color: color-mix(in srgb, var(--mark) 75%, #10262B); font-size: 16px; flex: none; }
.doc-pageh { display: flex; align-items: center; gap: 10px; }
.doc-pageh i { color: #0E6E76; font-size: 18px; }
.doc-more { display: inline-block; margin-left: 4px; font-weight: 700; color: #0E6E76; text-decoration: underline; text-underline-offset: 3px; white-space: nowrap; }

.doc-table-wrap { overflow-x: auto; margin: 6px 0 8px; }
.doc-table { width: 100%; border-collapse: separate; border-spacing: 0; background: #fff; border: 1px solid var(--sand-line-2); border-radius: 12px; overflow: hidden; font-size: 14.5px; line-height: 1.5; margin: 6px 0 14px; }
.doc-table th, .doc-table td { padding: 10px 14px; text-align: left; vertical-align: top; }
.doc-table thead th { background: #FCFBF7; font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); border-bottom: 1px solid var(--sand-line-2); }
.doc-table thead td { background: #FCFBF7; border-bottom: 1px solid var(--sand-line-2); }
.doc-table tbody tr + tr > * { border-top: 1px solid var(--sand-line); }
.doc-table tbody th { color: var(--ink); font-weight: 700; white-space: nowrap; }
.doc-plans { margin: 0; }
.doc-plans thead th { font-family: var(--font-display, inherit); font-size: 16px; letter-spacing: 0; text-transform: none; color: var(--ink); text-align: right; }
.doc-plans td { text-align: right; color: var(--ink); white-space: nowrap; }
.doc-plans tbody th { font-weight: 600; color: var(--ink-2); }

/* phone: the menu folds into a box at the top */
.doc-toc-phone { display: none; }
@media (max-width: 900px) {
  .doc-grid { grid-template-columns: 1fr; gap: 0; }
  .doc-nav { display: none; }
  .doc-toc-phone { display: block; margin-bottom: 28px; background: #fff; border: 1px solid var(--sand-line-2); border-radius: 12px; }
  .doc-toc-phone summary { display: flex; align-items: center; gap: 8px; padding: 12px 14px; font-size: 15px; font-weight: 700; color: var(--ink); cursor: pointer; list-style: none; border-radius: 12px; }
  .doc-toc-phone summary::-webkit-details-marker { display: none; }
  .doc-toc-phone[open] .doc-chev { rotate: 180deg; }
  .doc-toc-phone > ol { padding: 4px 16px 14px; display: flex; flex-direction: column; gap: 10px; border-top: 1px solid var(--sand-line); }
  .doc-toc-phone > ol > li { padding-top: 8px; }
  .doc-toc-phone ol ol { display: flex; flex-direction: column; gap: 2px; margin-top: 4px; padding-left: 12px; border-left: 2px solid var(--sand-line-2); }
  .doc-toc-phone a { display: block; padding: 4px 0; color: var(--ink); text-decoration: none; font-size: 14.5px; }
  .doc-toc-phone ol ol a { color: var(--ink-2); font-size: 14px; }
}
@media (max-width: 560px) {
  .doc-plans { table-layout: fixed; }
  .doc-plans thead td { width: 34%; }
  .doc-plans th, .doc-plans td { padding: 9px 8px; font-size: 13px; white-space: normal; }
  .doc-plans thead th { font-size: 13.5px; overflow-wrap: normal; }
  .doc-table tbody th { white-space: normal; }
}
</style>
