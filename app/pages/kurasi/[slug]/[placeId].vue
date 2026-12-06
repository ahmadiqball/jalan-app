<script setup lang="ts">
import type { GuideDetail, Place, PlaceDetail } from '~/types/guide'
import { placeTypeColor, placeTypeLabel, placeTypeIcon } from '~/utils/guide'
import { sizedPhoto } from '~/utils/route-book'

definePageMeta({ public: true })
const route = useRoute()
const localePath = useLocalePath()
const { searchUrl } = useMaps()
const { open: addToTrip } = useAddToTrip()
const session = useSessionStore()
const { isSaved, toggle, refresh: refreshSaved } = useSaved()
const placeId = computed(() => route.params.placeId as string)
const { t, locale } = useI18n()
onMounted(refreshSaved)

const { data: raw, error, status } = useGuideResource<PlaceDetail>(() => `/api/places/${placeId.value}`, () => `/api/member/places/${placeId.value}`, `place-${placeId.value}`)
// in the visitor's language (the team's English on /en)
const place = computed(() => (raw.value ? localizePlace(raw.value, locale.value) : null))
useHead(() => ({ title: (place.value?.name ?? t('app.kurasi.place')) + ' · Kurasi Kelana' }))

const gallery = computed(() => (place.value?.gallery ?? []).slice(0, 5))
// the price for the stamp's corner: "Rp 50,000 per orang" -> 50rb /orang; nothing when it can't be read
const stampPrice = computed(() => {
  const txt = place.value?.priceText || ''
  const m = txt.match(/Rp\s?([\d.,]+)\s*(rb|ribu|k|jt|juta)?/i)
  if (!m) return null
  let n = Number(m[1]!.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'))
  const u = (m[2] || '').toLowerCase()
  if (u === 'rb' || u === 'ribu' || u === 'k') n *= 1e3
  if (u === 'jt' || u === 'juta') n *= 1e6
  if (!Number.isFinite(n) || n <= 0) return null
  const value = n >= 1e6 ? `${(n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 })}jt` : n >= 1e3 ? `${Math.round(n / 1e3)}rb` : String(n)
  const per = /malam|night/i.test(txt) ? t('app.kurasi.perNight') : /orang|person|pax/i.test(txt) ? t('app.kurasi.perPerson') : ''
  return { value, per }
})
const mainImg = ref(0)
watch(() => place.value?.id, () => { mainImg.value = 0 })
function go(step: number) {
  const n = gallery.value.length
  if (n > 1) mainImg.value = (mainImg.value + step + n) % n
}
// horizontal swipe on touch screens
let touchX: number | null = null
function onTouchStart(e: TouchEvent) { touchX = e.touches[0]?.clientX ?? null }
function onTouchEnd(e: TouchEvent) {
  if (touchX === null) return
  const dx = (e.changedTouches[0]?.clientX ?? touchX) - touchX
  touchX = null
  if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
}
// Maps gets the Indonesian names: that's what it knows the place by
const mapHref = computed(() => (raw.value ? searchUrl({ name: raw.value.name, placeId: raw.value.gmapsPlaceId }, raw.value.destination.name) : '#'))

// what else is close by in the same destination, nearest first (when we know where things are)
const { data: destRaw } = useLazyFetch<GuideDetail>(() => `/api/guides/${raw.value?.destination.slug || route.params.slug}`, { key: () => `near-${route.params.slug}`, server: false })
const km = (a: Place, b: Place) => (a.lat == null || b.lat == null ? Infinity : Math.hypot((a.lng! - b.lng!) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat!) * 111)
const nearby = computed(() => {
  const here = place.value
  if (!here || !destRaw.value) return []
  const others = destRaw.value.places.filter((p) => p.id !== here.id)
  // without a pin for this place, "close by" means the same area; never a random pick
  const pool = here.lat == null
    ? others.filter((p) => !!here.area && p.area === here.area).map((p) => ({ p, d: Infinity }))
    : others.map((p) => ({ p, d: km(here, p) })).filter((x) => x.d <= 15)
  return pool.sort((a, b) => a.d - b.d).slice(0, 4).map((x) => ({ p: localizePlace(x.p as PlaceDetail, locale.value) as Place, d: x.d }))
})
const nearLabel = (d: number) => (d === Infinity ? '' : d < 1 ? t('app.kurasi.nearM', { n: Math.max(50, Math.round(d * 20) * 50) }) : t('app.kurasi.nearKm', { n: d < 10 ? d.toFixed(1).replace('.', ',') : Math.round(d) }))

const saved = computed(() => (place.value ? isSaved('place', place.value.id) : false))
function onSave() {
  if (!place.value) return
  if (!session.authed) return navigateTo(localePath(`/masuk?next=${encodeURIComponent(route.fullPath)}`))
  toggle('place', place.value.id)
}
</script>

<template>
  <div class="flex-1 w-full anim-rise">
    <div v-if="status === 'pending' && !place" class="max-w-[1000px] mx-auto p-[20px_20px_64px] md:p-[26px_32px_72px] flex flex-col gap-5">
      <CoreSkeleton class="h-[240px] md:h-[340px] w-full" rounded="rounded-card" />
      <CoreSkeleton class="h-8 w-1/2" />
      <CoreSkeleton class="h-4 w-2/3" />
      <SkeletonRows :count="3" />
    </div>
    <div v-else-if="error || !place" class="max-w-[700px] mx-auto p-16 text-center text-muted">
      {{ $t('app.kurasi.placeNotFound') }} <NuxtLink :to="localePath('/kurasi')" class="text-teal-600 font-600">{{ $t('app.kurasi.backToKurasi') }}</NuxtLink>
    </div>

    <div v-else class="max-w-[1160px] mx-auto p-[20px_20px_112px] md:p-[26px_32px_80px] flex flex-col gap-8" :style="{ '--c': placeTypeColor(place.type) }">
      <NuxtLink :to="localePath(`/kurasi/${place.destination.slug}`)" class="inline-flex items-center gap-1 text-[14px] font-600 text-muted hover:text-ink w-fit"><i class="i-lucide-chevron-left text-[16px]" aria-hidden="true" /> {{ $t('app.kurasi.backTo', { name: place.destination.name }) }}</NuxtLink>

      <div class="grid gap-8 md:gap-12 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] items-start">
        <!-- the photo as a stamp, with its price in the corner; more photos as small stamps under it -->
        <div class="pd-photos">
          <div
            class="pd-main"
            role="region"
            aria-roledescription="carousel"
            :aria-label="$t('app.kurasi.photosOf', { name: place.name })"
            @touchstart.passive="onTouchStart"
            @touchend="onTouchEnd"
          >
            <GuideStamp
              :key="mainImg"
              :src="gallery[Math.min(mainImg, gallery.length - 1)]"
              :alt="gallery.length > 1 ? $t('app.kurasi.photoN', { name: place.name, n: mainImg + 1, total: gallery.length }) : place.name"
              size="lg"
              :label="$t('app.kurasi.types.' + place.type, placeTypeLabel(place.type))"
              :value="stampPrice?.value"
              :unit="stampPrice?.per"
              :icon="placeTypeIcon(place.type)"
              :color="placeTypeColor(place.type)"
              class="pd-stamp"
            />
            <GuidePostmark :top="(place.area || '').split(',').pop()!.trim() || place.destination.name" :lines="place.area ? [place.destination.name] : []" class="pd-pm" />
            <template v-if="gallery.length > 1">
              <button type="button" :aria-label="$t('app.kurasi.prevPhoto')" class="pd-arrow left-[22px]" @click="go(-1)"><i class="i-lucide-chevron-left text-[20px]" aria-hidden="true" /></button>
              <button type="button" :aria-label="$t('app.kurasi.nextPhoto')" class="pd-arrow right-[22px]" @click="go(1)"><i class="i-lucide-chevron-right text-[20px]" aria-hidden="true" /></button>
            </template>
          </div>
          <div v-if="gallery.length > 1" class="pd-thumbs">
            <button
              v-for="(g, n) in gallery"
              :key="n"
              type="button"
              class="pd-thumb"
              :class="{ on: n === mainImg }"
              :style="{ '--r': (n % 2 ? 3 : -3) + 'deg' }"
              :aria-label="$t('app.kurasi.photo', { n: n + 1 })"
              :aria-current="n === mainImg ? 'true' : undefined"
              @click="mainImg = n"
            ><GuideStamp :src="sizedPhoto(g, 200)" size="xs" lazy /></button>
          </div>
        </div>

        <!-- the postcard: what it is, what it costs, where it is -->
        <div class="flex flex-col gap-5">
          <div>
            <span class="pd-kind"><i :class="placeTypeIcon(place.type)" aria-hidden="true" />{{ $t('app.kurasi.types.' + place.type, placeTypeLabel(place.type)) }}</span>
            <h1 class="font-display text-[clamp(30px,4.6vw,46px)] font-800 leading-[1.02] tracking-[-.02em] mt-3">{{ place.name }}</h1>
            <div class="flex items-center gap-[7px] text-[15px] text-ink-2 mt-2"><i class="i-lucide-map-pin text-[16px] text-teal-700" aria-hidden="true" /> {{ [place.area, place.destination.name].filter(Boolean).join(' · ') }}</div>
            <div v-if="place.tags?.length" class="flex gap-[6px] flex-wrap mt-3">
              <span v-for="tg in place.tags" :key="tg" class="pd-tag">#{{ tg }}</span>
            </div>
          </div>

          <div v-if="place.priceText || place.openHours" class="pd-ticket">
            <div v-if="place.priceText"><span>{{ $t('app.kurasi.priceLabel') }}</span><b class="tabular-nums">{{ place.priceText }}</b></div>
            <div v-if="place.openHours"><span>{{ $t('app.kurasi.hoursLabel') }}</span><b>{{ place.openHours }}</b></div>
          </div>

          <div class="flex gap-2 flex-wrap">
            <CoreButton variant="primary" class="!px-[18px] !py-[12px] !text-[15px]" @click="addToTrip(place)"><i class="i-lucide-plus text-[16px]" aria-hidden="true" /> {{ $t('app.kurasi.addToTrip') }}</CoreButton>
            <CoreButton variant="ghost" class="!px-[16px] !py-[12px] !text-[15px]" :class="saved ? '!bg-ink !text-[#F6C453] !border-ink' : ''" :aria-pressed="saved" @click="onSave"><i :class="saved ? 'i-lucide-bookmark-check' : 'i-lucide-bookmark'" class="text-[16px]" aria-hidden="true" /> {{ saved ? $t('app.kurasi.saved') : $t('app.kurasi.save') }}</CoreButton>
          </div>

          <!-- where it is, on our paper map -->
          <div class="pd-map-card">
            <ClientOnly v-if="place.lat != null && place.lng != null">
              <MapsCanvas
                variant="paper"
                :pins="[{ id: place.id, at: [place.lng, place.lat] }]"
                :center="[place.lng, place.lat]"
                :zoom="14.5"
                :interactive="false"
                :label="$t('app.kurasi.mapOf', { name: place.name })"
                class="pd-map"
              >
                <template #pin>
                  <span class="place-pin pin-drop"><i :class="placeTypeIcon(place.type)" aria-hidden="true" /></span>
                </template>
              </MapsCanvas>
            </ClientOnly>
            <div class="flex gap-2 flex-wrap p-3">
              <a :href="mapHref" target="_blank" rel="noopener" class="pd-link"><i class="i-lucide-map text-[16px]" aria-hidden="true" /> {{ $t('app.kurasi.seeInMaps') }}<i class="i-lucide-arrow-up-right text-[14px] opacity-60" aria-hidden="true" /></a>
              <a v-if="place.url" :href="place.url" target="_blank" rel="noopener" class="pd-link"><i class="i-lucide-globe text-[16px]" aria-hidden="true" /> {{ $t('app.kurasi.site') }}<i class="i-lucide-arrow-up-right text-[14px] opacity-60" aria-hidden="true" /></a>
            </div>
          </div>
        </div>
      </div>

      <!-- the story, and what we learned there -->
      <div v-if="place.longDesc || place.shortDesc || place.goodToKnow?.length || place.tips?.length" class="grid gap-8 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start">
        <div v-if="place.longDesc || place.shortDesc">
          <h2 class="font-display text-[24px] font-700">{{ $t('app.kurasi.aboutPlace') }}</h2>
          <p class="text-[16px] text-ink-2 leading-[1.7] mt-3 max-w-[64ch]">{{ place.longDesc || place.shortDesc }}</p>
        </div>
        <aside v-if="place.goodToKnow?.length || place.tips?.length" class="pd-note">
          <template v-if="place.goodToKnow?.length">
            <h3 class="font-display text-[18px] font-700 flex items-center gap-2"><i class="i-lucide-lightbulb text-[17px]" aria-hidden="true" />{{ $t('app.kurasi.goodToKnow') }}</h3>
            <ul class="mt-2 flex flex-col gap-2">
              <li v-for="(g, i) in place.goodToKnow" :key="i" class="flex gap-2 text-[15px] leading-[1.5]"><i class="i-lucide-check text-[16px] mt-[3px] shrink-0" aria-hidden="true" />{{ g }}</li>
            </ul>
          </template>
          <template v-if="place.tips?.length">
            <h3 class="font-display text-[18px] font-700 flex items-center gap-2" :class="{ 'mt-5': place.goodToKnow?.length }"><i class="i-lucide-sparkles text-[17px]" aria-hidden="true" />{{ $t('app.kurasi.tips') }}</h3>
            <ul class="mt-2 flex flex-col gap-2">
              <li v-for="(tp, i) in place.tips" :key="i" class="flex gap-2 text-[15px] leading-[1.5]"><i class="i-lucide-arrow-right text-[16px] mt-[3px] shrink-0" aria-hidden="true" />{{ tp }}</li>
            </ul>
          </template>
        </aside>
      </div>

      <!-- close by -->
      <section v-if="nearby.length" :aria-label="$t('app.kurasi.nearTitle')">
        <h2 class="font-display text-[24px] font-700">{{ $t('app.kurasi.nearTitle') }}</h2>
        <div class="pd-nears">
          <NuxtLink v-for="(n, i) in nearby" :key="n.p.id" :to="localePath(`/kurasi/${place.destination.slug}/${n.p.id}`)" class="pd-near" :style="{ '--r': (i % 2 ? 2 : -2) + 'deg' }">
            <GuideStamp :src="n.p.gallery?.[0] ? sizedPhoto(n.p.gallery[0], 330) : ''" size="md" :icon="placeTypeIcon(n.p.type)" :color="placeTypeColor(n.p.type)" lazy class="pd-near-stamp" />
            <span class="block font-700 text-[15px] leading-tight text-ink mt-2">{{ n.p.name }}</span>
            <span class="block text-[12.5px] text-muted mt-1">{{ $t('app.kurasi.types.' + n.p.type, placeTypeLabel(n.p.type)) }}<template v-if="nearLabel(n.d)"> · <span class="whitespace-nowrap">{{ nearLabel(n.d) }}</span></template></span>
          </NuxtLink>
        </div>
      </section>

      <!-- mobile: keep the main action in thumb reach once the header buttons scroll away -->
      <div class="md:hidden fixed inset-x-0 bottom-0 z-30 bg-paper/95 backdrop-blur border-t border-sand-line px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] flex items-center gap-3">
        <div class="flex-1 min-w-0">
          <div class="text-[14px] font-700 truncate">{{ place.name }}</div>
          <div v-if="place.priceText" class="text-[12px] text-muted truncate tabular-nums">{{ place.priceText }}</div>
        </div>
        <button type="button" class="pd-save-sm" :class="{ saved }" :aria-pressed="saved" :aria-label="saved ? $t('app.kurasi.saved') : $t('app.kurasi.save')" @click="onSave"><i :class="saved ? 'i-lucide-bookmark-check' : 'i-lucide-bookmark'" aria-hidden="true" /></button>
        <CoreButton variant="primary" class="!px-[16px] !py-[11px] !text-[14px] shrink-0" @click="addToTrip(place)"><i class="i-lucide-plus text-[16px]" aria-hidden="true" /> {{ $t('app.kurasi.addToTrip') }}</CoreButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pd-photos { display: flex; flex-direction: column; gap: 18px; align-items: center; }
.pd-main { position: relative; width: min(440px, 100%); rotate: -2deg; touch-action: pan-y; }
.pd-pm { left: -64px; top: 30px; width: 150px; height: 106px; rotate: -12deg; }
.pd-thumbs { display: flex; gap: 12px; flex-wrap: wrap; justify-content: center; }
.pd-thumb { width: 70px; rotate: var(--r); opacity: .72; transition: rotate .2s, opacity .2s, translate .2s; }
.pd-thumb:hover, .pd-thumb.on { rotate: 0deg; opacity: 1; translate: 0 -3px; }
.pd-thumb.on { outline: 2.5px solid #10262B; outline-offset: 2px; border-radius: 3px; }
.pd-nears { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 170px)); gap: 26px; margin-top: 16px; }
.pd-near { display: block; color: inherit; }
.pd-near-stamp { rotate: var(--r); transition: rotate .2s, translate .2s; }
.pd-near:hover { color: inherit; }
.pd-near:hover .pd-near-stamp { rotate: 0deg; translate: 0 -3px; }
.pd-near:focus-visible { outline: 3px solid #0E6E76; outline-offset: 4px; border-radius: 6px; }
.pd-arrow { position: absolute; top: 50%; translate: 0 -50%; width: 40px; height: 40px; border-radius: 999px; display: grid; place-items: center; background: rgba(255, 255, 255, .92); color: #10262B; box-shadow: 0 8px 16px -8px rgba(0, 0, 0, .5); transition: scale .15s; }
.pd-arrow:hover { scale: 1.08; }
.pd-kind { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: #fff; background: var(--c); }
.pd-tag { font-size: 13px; font-weight: 600; color: #3E5156; }
.pd-ticket { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; background: #fff; border-radius: 14px; box-shadow: 0 16px 28px -24px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .07); }
.pd-ticket > div { padding: 14px 18px; display: flex; flex-direction: column; gap: 3px; }
.pd-ticket > div + div { border-left: 2px dashed #ECE5D4; }
.pd-ticket span { font-size: 11px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #5E6E71; }
.pd-ticket b { font-size: 16px; font-weight: 700; color: #10262B; }
.pd-map-card { background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 16px 28px -24px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .07); }
.pd-map { height: 220px; }
.pd-link { display: inline-flex; align-items: center; gap: 7px; min-height: 40px; padding: 0 14px; border-radius: 999px; font-size: 14px; font-weight: 700; color: #10262B; box-shadow: inset 0 0 0 1.5px rgba(16, 38, 43, .14); transition: background .15s; }
.pd-link:hover { background: #F2EEE4; color: #10262B; }
.place-pin { width: 38px; height: 38px; border-radius: 999px; display: grid; place-items: center; color: #fff; font-size: 17px; background: var(--c); border: 3px solid #fff; box-shadow: 0 10px 18px -8px rgba(16, 38, 43, .7); }
.pd-note { position: relative; background: #FFE9A8; padding: 26px 22px 22px; rotate: 1deg; border-radius: 2px 2px 14px 2px; box-shadow: 0 22px 30px -24px rgba(16, 38, 43, .7); color: #10262B; }
.pd-note::before { content: ''; position: absolute; top: -10px; left: 50%; width: 92px; height: 22px; margin-left: -46px; rotate: -3deg; background: rgba(158, 211, 230, .85); }
.pd-save-sm { width: 44px; height: 44px; border-radius: 999px; display: grid; place-items: center; font-size: 18px; color: #10262B; box-shadow: inset 0 0 0 1.5px rgba(16, 38, 43, .16); }
.pd-save-sm.saved { background: #10262B; color: #F6C453; box-shadow: none; }
@media (max-width: 767px) {
  .pd-main { width: min(330px, 84%); }
  .pd-pm { left: -30px; top: 12px; width: 108px; height: 76px; }
  .pd-nears { display: flex; overflow-x: auto; gap: 16px; margin: 0 -20px; padding: 10px 20px 22px; scroll-snap-type: x mandatory; scrollbar-width: none; }
  .pd-near { flex: 0 0 138px; scroll-snap-align: start; }
}
@media (prefers-reduced-motion: reduce) { .pd-thumb, .pd-near-stamp { transition: none; } }
</style>
