<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { catIcon, catLabel, tone } from '~/utils/categories'
import { dayColor, distLabel, hopOf, kmBetween, stepDur, sizedPhoto, stopAt } from '~/utils/route-book'

/**
 * One page of a Rute Kelana guidebook. Chapter 0 is the introduction, then
 * one chapter per day, then the budget; each chapter is a spread, `side`
 * picks its left or right page.
 *
 *   introduction  left: cover photo, title, the facts   right: why, the order, a route map, contents
 *   a day         left: the day's story and its map     right: its steps as boarding passes
 *   budget        left: the money and where it goes      right: ready to go
 *
 * `ghost` is the copy drawn on a turning leaf: no headings or ids, hidden
 * from assistive tech, so the page isn't announced twice.
 */
const props = defineProps<{
  tp: Trip
  chapter: number
  side: 'l' | 'r'
  chapters: { key: string, label: string }[]
  creating?: boolean
  ghost?: boolean
  vtName?: string
  /** this page is the one showing: only then do its maps load */
  live?: boolean
}>()
const emit = defineEmits<{ go: [chapter: number], create: [] }>()
const { t, locale } = useI18n()
const { rp } = useMoney()

const last = computed(() => props.chapters.length - 1)
const kind = computed(() => (props.chapter === 0 ? 'intro' : props.chapter === last.value ? 'budget' : 'day'))
const day = computed(() => (kind.value === 'day' ? props.tp.days[props.chapter - 1] : undefined))
const dayIdx = computed(() => props.chapter - 1)
const pageNo = computed(() => props.chapter * 2 + (props.side === 'l' ? 1 : 2))

const dayTitle = (title: string, i: number) => (title && title !== 'Belum diberi nama' ? title : t('app.route.dayFallback', { n: i + 1 }))
const where = computed(() => (props.tp.place || '').split(',')[0]?.trim() || '')
const length = computed(() => routeLength(props.tp, locale.value))
const actCount = computed(() => props.tp.days.reduce((n, d) => n + d.acts.length, 0))
const perPerson = computed(() => routePerPerson(props.tp))
const total = computed(() => routeTotal(props.tp))
const budget = computed(() => routeBudget(props.tp))
const pct = (x: number) => `${Math.round(x * 100)}%`

const facts = computed(() => [
  ['i-lucide-calendar-days', t('app.route.facts', { length: length.value, acts: t('app.route.actCount', { n: actCount.value }, actCount.value) })],
  ['i-lucide-wallet', t('app.route.perPersonFact', { price: rp(perPerson.value) })],
  props.tp.story?.bestTime ? ['i-lucide-sun', t('app.route.bestTime', { v: props.tp.story.bestTime })] : null,
  props.tp.story?.goodFor ? ['i-lucide-users', t('app.route.goodFor', { v: props.tp.story.goodFor })] : null,
].filter(Boolean) as [string, string][])

// a day's journal: up to two photographs, and a note with its hours and cost
const dayPhotos = computed(() => (day.value?.acts || []).filter((a) => a.photo).slice(0, 2))
const daySpan = computed(() => {
  const times = (day.value?.acts || []).map((a) => a.time).filter(Boolean)
  return times.length ? (times.length > 1 ? `${times[0]} – ${times[times.length - 1]}` : times[0]) : ''
})
const dayCost = computed(() => (day.value?.acts || []).reduce((n, a) => n + (a.cost || 0), 0))

// maps: only once a stop on the page has a known spot
const hasMap = (acts: { lat?: number }[]) => acts.some((a) => a.lat != null)
const routeDays = computed(() => props.tp.days.map((d, i) => ({ acts: d.acts, color: dayColor(i) })))
const routeMapped = computed(() => props.tp.days.some((d) => hasMap(d.acts)))
const dayMapped = computed(() => !!day.value && hasMap(day.value.acts))

// between two steps: how far, and how you'd likely go
const hops = computed(() => (day.value?.acts || []).map((a, i, all) => {
  const prev = i > 0 ? stopAt(all[i - 1]!) : null
  const here = stopAt(a)
  if (!prev || !here) return null
  const km = kmBetween(prev, here)
  if (km < 0.08) return { same: true, icon: 'i-lucide-map-pin', text: t('app.route.samePlace') }
  const hop = hopOf(km)
  return { same: false, icon: hop.icon, text: `${t('app.route.hop.' + hop.mode)} ${distLabel(km)}` }
}))

const H = computed(() => (props.ghost ? 'div' : undefined))
</script>

<template>
  <div class="pg" :class="side === 'l' ? 'pg-l' : 'pg-r'" :aria-hidden="ghost || undefined" :inert="ghost || undefined">
    <!-- ───────── introduction ───────── -->
    <template v-if="kind === 'intro' && side === 'l'">
      <div class="eyebrow-sm">Rute Kelana · {{ $t('app.route.chapterIntro') }}</div>
      <component :is="H || 'h1'" class="font-display text-[34px] md:text-[44px] font-700 leading-[1] tracking-[-.02em] mt-2 text-balance">{{ tp.name }}</component>
      <p v-if="tp.place" class="text-[15px] text-ink-2 mt-2 flex items-center gap-[6px]"><i class="i-lucide-map-pin text-[15px] text-primary" aria-hidden="true" />{{ tp.place }}</p>
      <div class="intro-photo lx-tape" style="--tape:#F6C453" :style="vtName ? { viewTransitionName: vtName } : undefined">
        <img v-if="tp.cover" :src="sizedPhoto(tp.cover, 960)" :alt="ghost ? '' : tp.name" fetchpriority="high">
        <CoreCover v-else :mat="tp.mat" :photo-size="0" class="!absolute inset-0" />
      </div>
      <ul class="flex flex-col gap-2 mt-6 text-[15px] font-600 text-ink tabular-nums">
        <li v-for="[icon, text] in facts" :key="text" class="flex items-start gap-[9px]">
          <i :class="icon" class="text-[17px] text-teal-700 shrink-0 mt-[2px]" aria-hidden="true" /><span class="min-w-0">{{ text }}</span>
        </li>
      </ul>
    </template>

    <template v-else-if="kind === 'intro'">
      <template v-if="tp.story?.intro">
        <component :is="H || 'h2'" class="eyebrow-sm">{{ $t('app.route.whyTitle') }}</component>
        <p class="font-display text-[22px] md:text-[25px] leading-[1.35] tracking-[-.01em] text-ink mt-2">{{ tp.story.intro }}</p>
      </template>
      <template v-if="tp.story?.reasons?.length">
        <component :is="H || 'h2'" class="eyebrow-sm mt-8">{{ $t('app.route.orderTitle') }}</component>
        <ol class="flex flex-col gap-3 mt-3">
          <li v-for="(r, ri) in tp.story.reasons" :key="ri" class="flex gap-3 text-[15px] leading-[1.55]">
            <span class="font-display text-[18px] font-700 text-primary leading-[1.3] w-[26px] shrink-0 money">{{ ri + 1 }}</span>
            <span>{{ r }}</span>
          </li>
        </ol>
      </template>
      <template v-if="routeMapped">
        <component :is="H || 'h2'" class="eyebrow-sm mt-8">{{ $t('app.route.routeMap') }}</component>
        <RouteDayMap v-if="live && !ghost" :days="routeDays" :label="$t('app.route.routeMapAria', { name: tp.name })" class="aspect-[4/3] mt-3" />
        <div v-else class="aspect-[4/3] mt-3 rounded-[12px] paper-map" aria-hidden="true" />
      </template>
      <component :is="H || 'h2'" class="eyebrow-sm mt-8">{{ $t('app.route.contents') }}</component>
      <ol class="toc mt-2">
        <li v-for="(c, ci) in chapters.slice(1)" :key="c.key">
          <button type="button" :tabindex="ghost ? -1 : undefined" @click="emit('go', ci + 1)">
            <span class="toc-t"><i v-if="ci < chapters.length - 2" class="toc-dot" :style="{ background: dayColor(ci) }" aria-hidden="true" />{{ c.label }}</span>
            <span class="toc-dots" aria-hidden="true" />
            <span class="toc-p">{{ (ci + 1) * 2 + 1 }}</span>
          </button>
        </li>
      </ol>
      <div class="hidden md:flex items-center gap-3 mt-8 flex-wrap">
        <CoreButton variant="primary" :disabled="creating" class="active:scale-[.98]" :tabindex="ghost ? -1 : undefined" @click="emit('create')">
          <i class="i-lucide-copy-plus text-[16px]" aria-hidden="true" /> {{ creating ? $t('app.route.creating') : $t('app.route.create') }}
        </CoreButton>
        <span class="text-[13px] text-muted">{{ $t('app.route.editLater') }}</span>
      </div>
    </template>

    <!-- ───────── a day ───────── -->
    <template v-else-if="kind === 'day' && day && side === 'l'">
      <div class="eyebrow-sm">{{ $t('app.route.dayN', { n: dayIdx + 1 }) }}</div>
      <component :is="H || 'h2'" class="font-display text-[30px] md:text-[36px] font-700 leading-[1.05] tracking-[-.02em] mt-2 text-balance">{{ dayTitle(day.title, dayIdx) }}</component>
      <p v-if="day.story" class="text-[16px] text-ink leading-[1.65] mt-4">{{ day.story }}</p>

      <template v-if="dayMapped">
        <RouteDayMap v-if="live && !ghost" :days="[{ acts: day.acts, color: dayColor(dayIdx) }]" photos :label="$t('app.route.dayMapAria', { n: dayIdx + 1 })" class="day-map-box" />
        <div v-else class="day-map-box rounded-[12px] paper-map" aria-hidden="true" />
      </template>
      <div v-else-if="dayPhotos.length" class="day-photos" :class="{ two: dayPhotos.length > 1 }">
        <figure v-for="(a, pi) in dayPhotos" :key="a.id" class="day-photo lx-tape" :style="{ '--r': pi ? '4deg' : '-2.5deg', '--tape': pi ? '#9ED3E6' : '#F4A6A0' }">
          <img :src="sizedPhoto(a.photo, 500)" :alt="ghost ? '' : (a.place || a.title)" loading="lazy">
          <figcaption>{{ a.place || a.title }}</figcaption>
        </figure>
      </div>

      <div v-if="day.acts.length" class="note-card day-note" style="--r:-1.5deg">
        <div class="text-[12px] font-800 uppercase tracking-[.1em] text-ink-2">{{ $t('app.route.dayToday') }}</div>
        <div class="flex flex-wrap gap-x-5 gap-y-1 mt-1 text-[15px] font-700 text-ink money">
          <span v-if="daySpan">{{ daySpan }}</span>
          <span>{{ $t('app.route.dayStops', { n: day.acts.length }, day.acts.length) }}</span>
          <span v-if="dayCost">{{ $t('app.route.dayCost') }} ± {{ rp(dayCost) }}</span>
        </div>
      </div>
      <p v-else-if="!day.story" class="text-[15px] text-muted mt-4">{{ $t('app.route.freeDay') }}</p>
    </template>

    <template v-else-if="kind === 'day' && day">
      <component :is="H || 'h3'" class="eyebrow-sm">{{ $t('app.route.stepsTitle') }}</component>
      <ol v-if="day.acts.length" class="flex flex-col gap-4 mt-4">
        <li v-for="(a, ai) in day.acts" :key="a.id" class="pass" :class="{ 'has-hop': hops[ai] }">
          <div v-if="hops[ai]" class="hop" :style="{ '--c': dayColor(dayIdx) }">
            <i :class="hops[ai]!.icon" aria-hidden="true" /><span>{{ hops[ai]!.text }}</span>
          </div>
          <div class="pass-stub">
            <span class="pass-time money">{{ a.time || '—' }}</span>
            <span v-if="a.dur" class="pass-dur money">{{ stepDur(a.dur, locale) }}</span>
            <span class="pass-step" :style="{ background: dayColor(dayIdx) }">{{ ai + 1 }}</span>
          </div>
          <div class="pass-body">
            <div class="flex items-start justify-between gap-3">
              <span class="pass-cat" :style="{ background: tone(a.cat)[0], color: tone(a.cat)[1] }">
                <i :class="catIcon(tp.catIcons, a.cat)" class="text-[13px]" aria-hidden="true" />{{ catLabel(a.cat) }}
              </span>
              <span v-if="a.cost" class="pass-cost money">{{ rp(a.cost) }}</span>
            </div>
            <component :is="H || 'h4'" class="text-[16px] font-700 text-ink leading-snug mt-2">{{ a.title || a.place || catLabel(a.cat) }}</component>
            <div v-if="a.place && a.place !== a.title" class="text-[13px] text-muted mt-[2px] flex items-center gap-1">
              <i class="i-lucide-map-pin text-[13px]" aria-hidden="true" /> {{ a.place }}
            </div>
            <p v-if="a.what" class="text-[14px] text-ink-2 leading-[1.55] mt-2">{{ a.what }}</p>
            <p v-if="a.why" class="text-[14px] text-ink-2 leading-[1.55] mt-2"><span class="font-700 text-teal-700">{{ $t('app.route.whyHere') }}</span> {{ a.why }}</p>
          </div>
          <div v-if="a.tip" class="pass-tip">
            <i class="i-lucide-lightbulb text-[15px] shrink-0 mt-[1px]" aria-hidden="true" />
            <span><b>{{ $t('app.route.tip') }}</b> {{ a.tip }}</span>
          </div>
        </li>
      </ol>
      <p v-else class="text-[15px] text-muted mt-3">{{ $t('app.route.freeDay') }}</p>
    </template>

    <!-- ───────── budget ───────── -->
    <template v-else-if="kind === 'budget' && side === 'l'">
      <component :is="H || 'h2'" class="eyebrow-sm">{{ $t('app.route.budgetTitle') }}</component>
      <div class="flex items-baseline gap-x-2 flex-wrap mt-3">
        <span class="font-display text-[40px] md:text-[48px] font-700 leading-none money">± {{ rp(perPerson) }}</span>
        <span class="text-[16px] font-600 text-ink-2">{{ $t('app.route.perPerson') }}</span>
      </div>
      <i18n-t keypath="app.route.budgetTotal" tag="p" class="text-[14px] text-ink-2 mt-3" scope="global">
        <template #total><span class="font-700 text-ink money">{{ rp(total) }}</span></template>
        <template #people><span class="font-700 text-ink">{{ tp.people }}</span></template>
        <template #length><span class="font-700 text-ink">{{ length }}</span></template>
      </i18n-t>
      <p class="text-[14px] text-muted mt-1 flex items-center gap-[6px]">
        <i class="i-lucide-info text-[14px] shrink-0" aria-hidden="true" /> {{ tp.story?.budgetNote || $t('app.route.defaultBudgetNote') }}
      </p>
      <div v-if="budget.length" class="flex h-[14px] gap-[2px] mt-7" role="img" :aria-label="$t('app.route.budgetSplit', { parts: budget.map((b) => `${catLabel(b.cat)} ${pct(b.share)}`).join(', ') })">
        <span
          v-for="(b, bi) in budget"
          :key="b.cat"
          class="h-full"
          :class="[bi === 0 ? 'rounded-l-[4px]' : '', bi === budget.length - 1 ? 'rounded-r-[4px]' : '']"
          :style="{ width: b.share * 100 + '%', background: b.color }"
          :title="`${catLabel(b.cat)}: ${pct(b.share)}, ${rp(b.amount)}`"
        />
      </div>
      <ul class="receipt mt-5">
        <li v-for="b in budget" :key="b.cat">
          <span class="w-[10px] h-[10px] rounded-[3px] self-center" :style="{ background: b.color }" aria-hidden="true" />
          <span class="font-600 text-ink">{{ catLabel(b.cat) }}</span>
          <span class="text-muted money text-right">{{ pct(b.share) }}</span>
          <span class="text-right"><span class="font-600 text-ink money">{{ rp(Math.round(b.amount / Math.max(1, tp.people))) }}</span><span class="text-[12px] text-muted">{{ $t('app.route.perPersonShort') }}</span></span>
        </li>
      </ul>
    </template>

    <template v-else-if="kind === 'budget'">
      <div class="end">
        <span class="stamp text-primary end-stamp" aria-hidden="true">{{ $t('app.route.endpaper') }}</span>
        <component :is="H || 'h2'" class="font-display text-[28px] md:text-[34px] font-700 leading-[1.1] tracking-[-.02em]">{{ where ? $t('app.route.closeTitleTo', { where }) : $t('app.route.closeTitle') }}</component>
        <p class="text-[16px] text-ink-2 leading-[1.6] mt-3 max-w-[44ch]">{{ $t('app.route.closeBody') }}</p>
        <div class="flex items-center gap-3 mt-6 flex-wrap">
          <CoreButton variant="primary" :disabled="creating" class="active:scale-[.98]" :tabindex="ghost ? -1 : undefined" @click="emit('create')">
            <i class="i-lucide-copy-plus text-[16px]" aria-hidden="true" /> {{ creating ? $t('app.route.creating') : $t('app.route.create') }}
          </CoreButton>
        </div>
        <slot name="end" />
      </div>
    </template>

    <span class="pg-no money" aria-hidden="true">{{ pageNo }}</span>
  </div>
</template>

<style scoped>
.pg { position: relative; min-width: 0; padding: 30px 22px 54px; }
@media (min-width: 768px) {
  .pg { padding: 46px 48px 64px; }
  .pg-l { padding-right: 56px; }
  .pg-r { padding-left: 56px; }
}
.eyebrow-sm { font-size: 12px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: #0A4F55; }
.pg-no { position: absolute; bottom: 22px; font-size: 12px; font-weight: 700; color: #8C9493; }
.pg-l .pg-no { left: 48px; }
.pg-r .pg-no { right: 48px; }
@media (max-width: 767px) { .pg-l .pg-no, .pg-r .pg-no { left: 22px; right: auto; } }

.intro-photo { position: relative; margin-top: 26px; aspect-ratio: 4 / 3; background: #fff; padding: 9px 9px 9px; border-radius: 4px; rotate: -1.5deg; box-shadow: 0 22px 32px -22px rgba(16, 38, 43, .6); }
.intro-photo img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 2px; }

.toc li button { display: grid; grid-template-columns: auto minmax(14px, 1fr) auto; align-items: baseline; gap: 8px; width: 100%; padding: 7px 0; text-align: left; font-size: 15px; color: #10262B; border-radius: 6px; }
.toc li button:hover .toc-t { text-decoration: underline; text-decoration-thickness: 2px; text-decoration-color: var(--c, #B8521F); text-underline-offset: 3px; }
.toc-t { display: inline-flex; align-items: baseline; }
.toc-t { font-weight: 600; transition: color .15s; }
.toc-dots { border-bottom: 2px dotted rgba(16, 38, 43, .22); translate: 0 -4px; }
.toc-p { font-size: 13px; font-weight: 700; color: #5E6E71; font-variant-numeric: tabular-nums; }

.day-photos { position: relative; margin-top: 26px; display: grid; }
.day-photos.two { grid-template-columns: 1.15fr 1fr; gap: 0; }
.day-photo { position: relative; margin: 0; background: #fff; padding: 8px 8px 10px; border-radius: 4px; rotate: var(--r); box-shadow: 0 20px 30px -20px rgba(16, 38, 43, .6); }
.day-photos.two .day-photo:nth-child(2) { margin: 46px 0 0 -18px; }
.day-photo img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; display: block; border-radius: 2px; }
.day-photo figcaption { padding-top: 7px; font-size: 13px; font-weight: 700; text-align: center; color: #33474C; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.day-note { position: relative; margin-top: 30px; padding: 14px 18px; border-radius: 4px; max-width: 360px; }

/* a step as a boarding pass: a stub with the time, a perforated tear line, the details */
.pass { position: relative; display: grid; grid-template-columns: 76px minmax(0, 1fr); background: #fff; border-radius: 14px; box-shadow: 0 14px 26px -20px rgba(16, 38, 43, .55), inset 0 0 0 1px rgba(16, 38, 43, .07); }
.pass-stub { display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 14px 6px; border-right: 2px dashed rgba(16, 38, 43, .16); position: relative; }
.pass-stub::before, .pass-stub::after { content: ''; position: absolute; right: -9px; width: 16px; height: 16px; border-radius: 50%; background: var(--paper, #FFFDF7); }
.pass-stub::before { top: -8px; box-shadow: inset 0 -1px 0 rgba(16, 38, 43, .07); }
.pass-stub::after { bottom: -8px; box-shadow: inset 0 1px 0 rgba(16, 38, 43, .07); }
.pass-time { font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 19px; font-weight: 700; color: #10262B; }
.pass-dur { font-size: 12px; color: #5E6E71; font-weight: 600; }
.pass-step { margin-top: auto; width: 22px; height: 22px; border-radius: 999px; display: grid; place-items: center; font-size: 11px; font-weight: 800; color: #fff; }
.pass.has-hop { margin-top: 30px; }
.hop { position: absolute; left: 0; bottom: calc(100% + 6px); display: flex; align-items: center; gap: 6px; padding-left: 28px; font-size: 12px; font-weight: 700; color: #5E6E71; white-space: nowrap; }
.hop::before { content: ''; position: absolute; left: 37px; top: -18px; bottom: -8px; border-left: 2px dashed var(--c); opacity: .5; z-index: -1; }
.hop i { font-size: 14px; color: var(--c); background: var(--paper, #FFFDF7); border-radius: 999px; padding: 2px; box-sizing: content-box; }
.day-map-box { position: relative; display: block; margin-top: 24px; aspect-ratio: 4 / 3.6; }
.toc-dot { display: inline-block; width: 9px; height: 9px; border-radius: 999px; margin-right: 9px; translate: 0 -1px; }
.pass-body { padding: 14px 16px 14px; min-width: 0; }
.pass-cat { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 700; border-radius: 999px; padding: 3px 10px; }
.pass-cost { font-size: 14px; font-weight: 800; color: #10262B; white-space: nowrap; }
.pass-tip { grid-column: 1 / -1; display: flex; gap: 8px; padding: 10px 16px; font-size: 13.5px; line-height: 1.5; color: #4A3A10; background: #FCE7B0; border-radius: 0 0 14px 14px; }

.receipt { display: grid; }
.receipt li { display: grid; grid-template-columns: 10px 1fr 44px auto; align-items: baseline; gap: 10px; padding: 10px 0; font-size: 14px; border-bottom: 1px dashed rgba(16, 38, 43, .16); }
.receipt li:last-child { border-bottom: 0; }

.end { position: relative; padding-top: 34px; }
.end-stamp { position: absolute; top: 0; right: 0; font-size: 13px; rotate: 8deg; }
</style>
