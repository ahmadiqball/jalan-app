<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { bookIndex, bookLook, takeBookOpening } from '~/utils/route-book'

/**
 * A Rute Kelana route as an open guidebook. Ribbons mark the chapters
 * (introduction, each day, the budget); every chapter is a spread of two
 * pages, and moving between chapters turns a leaf over the gutter. Opened
 * from the shelf, the cover flies in and swings open first.
 *
 * Every page is in the server HTML (only the current chapter shows), so the
 * whole guide stays shareable and readable to search engines. The chapter
 * lives in the URL hash (#hari-2) so a link can point at a day.
 * Phones read the two pages stacked, chapter by chapter.
 */
definePageMeta({ public: true })

const route = useRoute()
const localePath = useLocalePath()
const session = useSessionStore()
const trips = useTripsStore()
const { flash } = useToast()
const { t, locale } = useI18n()
const { apiFetch } = useApi()
const { requireTripSlot } = useSubscription()
const { templates } = useTemplatesList()

const slug = computed(() => String(route.params.slug))

// drafts are not in the public list; an admin previewing one gets it from the admin list
const draft = ref<Trip | null>(null)
const lookedForDraft = ref(false)
const live = computed(() => findRoute(templates.value, slug.value))
// the admin's draft comes raw from the admin API: give it the visitor's language too
const tp = computed(() => live.value || (draft.value ? localizeRoute(draft.value, locale.value) : null))
const n = computed(() => (live.value ? bookIndex(templates.value, live.value) : 0))

// licence attributions for every credited photo, shown once at the end of the book
const credits = computed(() => {
  const r = tp.value
  if (!r) return []
  const out: { what: string; credit: string; source?: string }[] = []
  if (r.cover && r.story?.coverCredit) out.push({ what: t('app.route.cover'), credit: r.story.coverCredit, source: r.story.coverSource })
  for (const d of r.days) for (const a of d.acts) if (a.photo && a.photoCredit) out.push({ what: a.place || a.title, credit: a.photoCredit, source: a.photoSource })
  return out
})

useSeoMeta({
  title: () => (tp.value ? t('app.route.seoTitle', { name: tp.value.name }) : 'Rute Kelana'),
  description: () => tp.value?.story?.intro || (tp.value ? t('app.route.seoDesc', { n: tp.value.days.length, place: tp.value.place }) : ''),
  ogImage: () => tp.value?.cover || undefined,
})

// ── chapters ──
const dayTitle = (title: string, i: number) => (title && title !== 'Belum diberi nama' ? title : t('app.route.dayFallback', { n: i + 1 }))
const chapters = computed(() => {
  const r = tp.value
  if (!r) return []
  return [
    { key: 'pengantar', label: t('app.route.chapterIntro'), short: t('app.route.chapterIntro') },
    ...r.days.map((d, i) => ({ key: `hari-${i + 1}`, label: `${t('app.route.dayN', { n: i + 1 })} · ${dayTitle(d.title, i)}`, short: t('app.route.dayN', { n: i + 1 }) })),
    { key: 'anggaran', label: t('app.route.chapterBudget'), short: t('app.route.chapterBudget') },
  ]
})
const RIBBONS = ['#F0713A', '#0E6E76', '#F6C453', '#4FA9CF', '#9C86D6', '#E9819B', '#2E9A9A', '#B8521F', '#10262B']
const ribbon = (i: number) => RIBBONS[i % RIBBONS.length]

const ch = ref(0)
const leftCh = ref(0)
const rightCh = ref(0)
const leaf = ref<{ dir: 1 | -1, front: number, back: number } | null>(null)
let turnTimer: ReturnType<typeof setTimeout> | undefined
const bookEl = ref<HTMLElement>()
const TURN_MS = 700

const wide = () => window.matchMedia('(min-width: 768px)').matches
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function settle(to: number) {
  clearTimeout(turnTimer)
  leaf.value = null
  ch.value = leftCh.value = rightCh.value = to
}
/** go to a chapter: on a wide screen a leaf turns over the gutter, otherwise the pages just change */
function turn(to: number) {
  const last = chapters.value.length - 1
  if (to < 0 || to > last || to === ch.value) return
  const from = ch.value
  if (leaf.value) settle(from)
  if (!wide() || still()) {
    settle(to)
    const top = bookEl.value?.getBoundingClientRect().top ?? 0
    if (top < 0) bookEl.value?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' })
    return
  }
  ch.value = to
  if (to > from) {
    // the right page lifts and lands on the left, showing the next chapter's left page
    leaf.value = { dir: 1, front: from, back: to }
    rightCh.value = to
  } else {
    // the left page lifts back over to the right
    leaf.value = { dir: -1, front: to, back: from }
    leftCh.value = to
  }
  turnTimer = setTimeout(() => settle(to), TURN_MS)
  const top = bookEl.value?.getBoundingClientRect().top ?? 0
  if (top < -40) bookEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// the chapter in the URL hash, so a day can be linked
watch(ch, (c) => {
  const key = chapters.value[c]?.key
  if (!import.meta.client || !key) return
  history.replaceState(history.state, '', c === 0 ? location.pathname + location.search : `#${key}`)
})

function onKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  if (el?.closest('input, textarea, select, [contenteditable], [role="menu"], [role="dialog"]')) return
  if (e.key === 'ArrowRight') turn(ch.value + 1)
  else if (e.key === 'ArrowLeft') turn(ch.value - 1)
}

// ── opening the book ──
// From the shelf, the cover arrives by view transition; on a wide screen it
// lands on the right page as a closed cover and swings open over the gutter.
const flap = ref<'none' | 'closed' | 'open' | 'gone'>('none')
const vtPhoto = ref(false)
onMounted(async () => {
  window.addEventListener('keydown', onKey)
  const key = location.hash.slice(1)
  const at = chapters.value.findIndex((c) => c.key === key)
  if (at > 0) settle(at)

  const opening = takeBookOpening()
  if (opening && at <= 0 && !still()) {
    if (wide()) flap.value = 'closed'
    else vtPhoto.value = true
    await opening
    vtPhoto.value = false
    if (flap.value !== 'closed') return
    await new Promise((r) => setTimeout(r, 60))
    flap.value = 'open'
    setTimeout(() => { flap.value = 'gone' }, 1150)
    setTimeout(() => { flap.value = 'none' }, 1600)
  }
})
onMounted(async () => {
  if (live.value || !session.authed) { lookedForDraft.value = true; return }
  try { draft.value = findRoute(await apiFetch<Trip[]>('/api/admin/templates'), slug.value) } catch { /* not an admin */ }
  lookedForDraft.value = true
})
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); clearTimeout(turnTimer) })

const creating = ref(false)
async function createSimilar() {
  const r = tp.value
  if (!r || creating.value) return
  if (!session.authed) return navigateTo(localePath(`/masuk?next=${encodeURIComponent(route.fullPath)}`))
  if (!requireTripSlot()) return
  creating.value = true
  try {
    const id = trips.cloneTrip(r, { owner: { name: session.name, email: session.email } })
    flash(t('app.templates.used'))
    await navigateTo(localePath(`/trip/${id}/days`))
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <div class="flex-1 w-full pb-[calc(96px+var(--safe-b))] md:pb-16">
    <!-- not found (wait for the draft lookup before saying so) -->
    <div v-if="!tp && lookedForDraft" class="max-w-[700px] mx-auto p-16 text-center text-muted">
      {{ $t('app.route.notFound') }} <NuxtLink :to="localePath('/rute')" class="text-teal-600 font-600">{{ $t('app.route.seeAll') }}</NuxtLink>
    </div>
    <div v-else-if="!tp" class="max-w-[1180px] mx-auto p-[30px_20px] md:p-[30px_32px] flex flex-col gap-4">
      <CoreSkeleton class="h-[560px] w-full" rounded="rounded-hero" />
    </div>

    <article v-else class="max-w-[1240px] mx-auto px-[14px] sm:px-[20px] md:px-[32px] pt-4 md:pt-6">
      <div v-if="tp.published === false" class="mb-4 bg-sand-100 border border-sand-line rounded-[14px] px-4 py-[10px] text-[14px] text-ink-2 flex items-center gap-2">
        <AdminPublishBadge :published="false" /> {{ $t('app.route.draftPreview') }}
      </div>

      <div class="flex items-center justify-between gap-3">
        <NuxtLink :to="localePath('/rute')" class="inline-flex items-center gap-1 text-[14px] font-700 text-ink-2 hover:text-ink min-h-[44px]">
          <i class="i-lucide-library-big text-[17px]" aria-hidden="true" /> {{ $t('app.route.shelf') }}
        </NuxtLink>
        <CoreButton variant="primary" :disabled="creating" class="hidden md:inline-flex active:scale-[.98]" @click="createSimilar">
          <i class="i-lucide-copy-plus text-[16px]" aria-hidden="true" /> {{ creating ? $t('app.route.creating') : $t('app.route.create') }}
        </CoreButton>
      </div>

      <!-- ribbons: one bookmark per chapter, sticking out of the top of the book -->
      <nav class="ribbons" :aria-label="$t('app.route.chapters')">
        <button
          v-for="(c, ci) in chapters"
          :key="c.key"
          type="button"
          class="ribbon"
          :class="{ on: ci === ch }"
          :style="{ '--rb': ribbon(ci) }"
          :aria-current="ci === ch ? 'page' : undefined"
          :title="c.label"
          @click="turn(ci)"
        >{{ c.short }}</button>
      </nav>

      <div ref="bookEl" class="book scroll-mt-[calc(var(--topbar-h)+64px)]">
        <div class="spread">
          <template v-for="(c, ci) in chapters" :key="c.key">
            <RouteBookPage
              v-show="leftCh === ci"
              :tp="tp"
              :chapter="ci"
              side="l"
              :chapters="chapters"
              :creating="creating"
              :live="leftCh === ci"
              :vt-name="ci === 0 && vtPhoto ? 'route-book' : undefined"
              class="page page-l"
              @go="turn"
              @create="createSimilar"
            />
            <RouteBookPage
              v-show="rightCh === ci"
              :tp="tp"
              :chapter="ci"
              side="r"
              :chapters="chapters"
              :creating="creating"
              :live="rightCh === ci"
              class="page page-r"
              @go="turn"
              @create="createSimilar"
            >
              <template #end>
                <p v-if="credits.length" class="text-[12px] text-muted leading-[1.7] mt-10">
                  <span class="font-700">{{ $t('app.route.credits') }}</span>
                  <template v-for="(cr, cri) in credits" :key="cri">
                    {{ cr.what }}: <a v-if="cr.source" :href="cr.source" target="_blank" rel="noopener" class="underline decoration-sand-line3 hover:text-ink">{{ cr.credit }}</a><template v-else>{{ cr.credit }}</template>{{ cri < credits.length - 1 ? ' · ' : '.' }}
                  </template>
                </p>
              </template>
            </RouteBookPage>
          </template>
        </div>

        <!-- the leaf being turned: last chapter's right page on its front, the next one's left page on its back -->
        <div v-if="leaf" class="leaf" :class="leaf.dir > 0 ? 'fwd' : 'back'" aria-hidden="true">
          <RouteBookPage :tp="tp" :chapter="leaf.front" side="r" :chapters="chapters" ghost class="leaf-face leaf-front page page-r" />
          <RouteBookPage :tp="tp" :chapter="leaf.back" side="l" :chapters="chapters" ghost class="leaf-face leaf-back page page-l" />
        </div>

        <!-- the cover, arriving from the shelf and swinging open -->
        <div v-if="flap === 'closed' || flap === 'open' || flap === 'gone'" class="flap" :class="flap" aria-hidden="true">
          <div class="flap-face flap-front" :style="flap === 'closed' ? { viewTransitionName: 'route-book' } : undefined">
            <RouteBookCover :route="tp" :n="n" :px="960" />
          </div>
          <div class="flap-face flap-inside" :style="{ '--bg': bookLook(n).bg }" />
        </div>
      </div>

      <!-- turn the page -->
      <div class="flex items-center justify-between gap-3 mt-6">
        <button type="button" class="pager" :disabled="ch <= 0" :aria-label="$t('app.route.prevPage')" @click="turn(ch - 1)">
          <i class="i-lucide-arrow-left text-[18px]" aria-hidden="true" />
          <span class="hidden sm:inline truncate max-w-[24ch]">{{ chapters[ch - 1]?.short }}</span>
        </button>
        <span class="text-[13px] font-700 text-muted tabular-nums">{{ ch + 1 }} / {{ chapters.length }}</span>
        <button type="button" class="pager" :disabled="ch >= chapters.length - 1" :aria-label="$t('app.route.nextPage')" @click="turn(ch + 1)">
          <span class="hidden sm:inline truncate max-w-[24ch]">{{ chapters[ch + 1]?.short }}</span>
          <i class="i-lucide-arrow-right text-[18px]" aria-hidden="true" />
        </button>
      </div>

      <!-- phone: the main action stays in reach -->
      <div class="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur border-t border-sand-line px-4 pt-3" style="padding-bottom:max(12px, env(safe-area-inset-bottom))">
        <CoreButton variant="primary" block :disabled="creating" class="active:scale-[.98]" @click="createSimilar">
          <i class="i-lucide-copy-plus text-[16px]" aria-hidden="true" /> {{ creating ? $t('app.route.creating') : $t('app.route.create') }}
        </CoreButton>
        <div class="text-[12px] text-muted text-center mt-[6px]">{{ $t('app.route.editLater') }}</div>
      </div>
    </article>
  </div>
</template>

<style scoped>
/* ribbons */
.ribbons { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 18px 4px 0; margin-top: 4px; position: relative; z-index: 1; }
.ribbons::-webkit-scrollbar { display: none; }
.ribbon {
  flex: 0 0 auto; position: relative; min-height: 44px; padding: 10px 14px 16px; translate: 0 14px;
  background: var(--rb); color: #fff; font-size: 13px; font-weight: 800; white-space: nowrap;
  border-radius: 4px 4px 0 0; clip-path: polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - 8px), 0 100%);
  box-shadow: inset 0 -12px 12px -12px rgba(0, 0, 0, .25);
  transition: translate .3s cubic-bezier(.2, .8, .2, 1), filter .2s;
}
.ribbon:hover { translate: 0 6px; }
.ribbon.on { translate: 0 -4px; padding-bottom: 22px; }
.ribbon:focus-visible { outline: 3px solid #10262B; outline-offset: 2px; }
.ribbon[style*='#F6C453'] { color: #10262B; }

/* the open book */
.book { position: relative; perspective: 2600px; }
.spread {
  position: relative; display: grid; grid-template-columns: 1fr;
  background: #FFFDF7; border-radius: 10px;
  box-shadow: 0 1px 0 #fff inset, 0 40px 60px -40px rgba(16, 38, 43, .55), 0 0 0 1px rgba(16, 38, 43, .06);
}
.page { --paper: #FFFDF7; background: var(--paper); }
@media (min-width: 768px) {
  .spread { grid-template-columns: 1fr 1fr; border-radius: 8px 8px 12px 12px; }
  /* page block under the spread, and the gutter's shade */
  .spread::before { content: ''; position: absolute; inset: auto 6px -7px; height: 10px; border-radius: 0 0 10px 10px; background: repeating-linear-gradient(180deg, #F3EBDD 0 2px, #E7DCCA 2px 3px); z-index: -1; }
  .page-l { grid-column: 1; grid-row: 1; border-radius: 8px 0 0 12px; background: linear-gradient(270deg, rgba(16, 38, 43, .12), rgba(16, 38, 43, 0) 7%) , var(--paper); }
  .page-r { grid-column: 2; grid-row: 1; border-radius: 0 8px 12px 0; background: linear-gradient(90deg, rgba(16, 38, 43, .14), rgba(16, 38, 43, 0) 7%), var(--paper); }
}
@media (max-width: 767px) {
  .page-r { border-top: 1px dashed rgba(16, 38, 43, .14); }
}

/* a leaf turning over the gutter */
.leaf { position: absolute; top: 0; bottom: 0; left: 50%; width: 50%; transform-style: preserve-3d; transform-origin: 0 50%; z-index: 4; pointer-events: none; }
.leaf.fwd { animation: leafFwd .7s cubic-bezier(.45, .05, .25, 1) both; }
.leaf.back { animation: leafBack .7s cubic-bezier(.45, .05, .25, 1) both; }
.leaf-face { position: absolute; inset: 0; overflow: hidden; backface-visibility: hidden; }
.leaf-back { transform: rotateY(180deg); }
.leaf-face::after { content: ''; position: absolute; inset: 0; pointer-events: none; animation: leafShade .7s ease-in-out both; }
@keyframes leafFwd { from { transform: rotateY(0deg); } to { transform: rotateY(-180deg); } }
@keyframes leafBack { from { transform: rotateY(-180deg); } to { transform: rotateY(0deg); } }
@keyframes leafShade { 0%, 100% { background: rgba(16, 38, 43, 0); } 50% { background: rgba(16, 38, 43, .16); } }

/* the cover, swinging open */
.flap { position: absolute; top: -6px; bottom: -6px; left: 50%; width: calc(50% + 6px); transform-style: preserve-3d; transform-origin: 0 50%; z-index: 5; pointer-events: none; transition: transform 1.15s cubic-bezier(.6, .04, .22, 1), opacity .35s ease .95s; }
.flap.open, .flap.gone { transform: rotateY(-180deg); }
.flap.gone { opacity: 0; }
.flap-face { position: absolute; inset: 0; backface-visibility: hidden; border-radius: 4px 10px 10px 4px; overflow: hidden; box-shadow: 0 30px 50px -30px rgba(16, 38, 43, .7); }
.flap-inside { transform: rotateY(180deg); background: radial-gradient(circle at 20% 20%, rgba(255, 255, 255, .18) 0 2px, transparent 3px) 0 0 / 22px 22px, var(--bg); border-radius: 10px 4px 4px 10px; }

.pager { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border-radius: 999px; background: #fff; color: #10262B; font-size: 14px; font-weight: 700; box-shadow: 0 8px 18px -10px rgba(16, 38, 43, .5), inset 0 0 0 1px rgba(16, 38, 43, .1); transition: background .2s, opacity .2s; }
.pager:hover:not(:disabled) { background: #F6C453; }
.pager:disabled { opacity: .35; cursor: default; }

@media (prefers-reduced-motion: reduce) { .ribbon, .flap { transition: none; } }
</style>
