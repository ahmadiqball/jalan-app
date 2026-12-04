<script setup lang="ts">
import type { PlaceDetail } from '~/types/guide'
import { placeTypeColor, placeTypeLabel, placeTypeIcon, placeTypeToCat } from '~/utils/guide'
import { tone } from '~/utils/categories'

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

    <div v-else class="max-w-[1000px] mx-auto p-[20px_20px_112px] md:p-[26px_32px_72px] flex flex-col gap-5">
      <NuxtLink :to="localePath(`/kurasi/${place.destination.slug}`)" class="inline-flex items-center gap-1 text-[14px] font-600 text-muted hover:text-teal-700 w-fit"><i class="i-lucide-chevron-left text-[16px]" /> {{ $t('app.kurasi.backTo', { name: place.destination.name }) }}</NuxtLink>

      <!-- gallery carousel (max 5) -->
      <div
        v-if="gallery.length"
        class="relative rounded-card overflow-hidden h-[240px] md:h-[380px] bg-sand-100 touch-pan-y"
        role="region"
        aria-roledescription="carousel"
        :aria-label="$t('app.kurasi.photosOf', { name: place.name })"
        @touchstart.passive="onTouchStart"
        @touchend="onTouchEnd"
      >
        <img
          :src="gallery[Math.min(mainImg, gallery.length - 1)]"
          :alt="gallery.length > 1 ? $t('app.kurasi.photoN', { name: place.name, n: mainImg + 1, total: gallery.length }) : place.name"
          class="w-full h-full object-cover select-none"
          draggable="false"
        >
        <template v-if="gallery.length > 1">
          <button type="button" :aria-label="$t('app.kurasi.prevPhoto')" class="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 shadow flex items-center justify-center text-ink-2 hover:bg-white" @click="go(-1)"><i class="i-lucide-chevron-left text-[20px]" aria-hidden="true" /></button>
          <button type="button" :aria-label="$t('app.kurasi.nextPhoto')" class="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 shadow flex items-center justify-center text-ink-2 hover:bg-white" @click="go(1)"><i class="i-lucide-chevron-right text-[20px]" aria-hidden="true" /></button>
          <div class="absolute top-3 right-3 rounded-pill bg-black/55 text-white text-[12px] font-700 px-[9px] py-[3px] money" aria-hidden="true">{{ mainImg + 1 }}/{{ gallery.length }}</div>
          <!-- dots: 7px visual, 24px hit area -->
          <div class="absolute bottom-1 left-1/2 -translate-x-1/2 flex">
            <button
              v-for="n in gallery.length"
              :key="n"
              type="button"
              class="h-[24px] min-w-[24px] px-[3px] flex items-center justify-center"
              :aria-label="$t('app.kurasi.photo', { n })"
              :aria-current="n - 1 === mainImg ? 'true' : undefined"
              @click="mainImg = n - 1"
            >
              <span class="block h-[7px] rounded-full transition-all" :class="n - 1 === mainImg ? 'bg-white w-[20px]' : 'bg-white/60 w-[7px]'" />
            </button>
          </div>
        </template>
      </div>
      <div v-else class="h-[220px] md:h-[300px] rounded-card flex items-center justify-center" :style="{ background: tone(placeTypeToCat(place.type))[0] }">
        <i :class="placeTypeIcon(place.type)" class="text-[56px]" :style="{ color: tone(placeTypeToCat(place.type))[1] }" />
      </div>

      <!-- title + actions -->
      <div class="flex items-start justify-between gap-4 flex-wrap">
        <div class="min-w-0">
          <h1 class="font-display text-[clamp(24px,4vw,32px)] font-700 leading-tight">{{ place.name }}</h1>
          <div class="flex items-center gap-[7px] text-[14px] text-ink-2 mt-1"><i class="i-lucide-map-pin text-[16px] text-teal-700" /> {{ place.area || place.destination.name }}</div>
        </div>
        <div class="flex gap-2 shrink-0">
          <CoreButton variant="ghost" class="!px-[15px] !py-[10px] !text-[14px]" :class="saved ? '!text-teal-700 !border-teal-600' : ''" @click="onSave"><i :class="saved ? 'i-lucide-bookmark-check' : 'i-lucide-bookmark'" class="text-[16px]" /> {{ saved ? $t('app.kurasi.saved') : $t('app.kurasi.save') }}</CoreButton>
          <CoreButton variant="primary" class="!px-[16px] !py-[10px] !text-[14px]" @click="addToTrip(place)"><i class="i-lucide-plus text-[16px]" /> {{ $t('app.kurasi.addToTrip') }}</CoreButton>
        </div>
      </div>

      <!-- tags -->
      <div v-if="place.tags?.length" class="flex gap-[7px] flex-wrap">
        <span class="inline-flex items-center gap-1 rounded-pill bg-teal-100 text-teal-700 px-[11px] py-[5px] text-[12px] font-700"><i :class="placeTypeIcon(place.type)" class="text-[12px]" /> {{ $t('app.kurasi.types.' + place.type, placeTypeLabel(place.type)) }}</span>
        <span v-for="t in place.tags" :key="t" class="rounded-pill bg-paper text-ink-2 px-[11px] py-[5px] text-[12px] font-600">{{ t }}</span>
      </div>

      <!-- info row -->
      <div class="grid gap-3" style="grid-template-columns:repeat(auto-fit,minmax(min(180px,100%),1fr))">
        <div v-if="place.priceText" class="card p-[14px_16px] flex items-center gap-3"><i class="i-lucide-tag text-[20px] text-teal-700" /><div><div class="money text-[16px] font-700">{{ place.priceText }}</div><div class="text-[12px] text-muted">{{ $t('app.kurasi.priceLabel') }}</div></div></div>
        <div v-if="place.openHours" class="card p-[14px_16px] flex items-center gap-3"><i class="i-lucide-clock text-[20px] text-teal-700" /><div><div class="text-[14px] font-600">{{ place.openHours }}</div><div class="text-[12px] text-muted">{{ $t('app.kurasi.hoursLabel') }}</div></div></div>
      </div>

      <div class="grid gap-5 md:grid-cols-[1.6fr_1fr]">
        <div class="flex flex-col gap-5">
          <!-- tentang -->
          <div v-if="place.longDesc || place.shortDesc">
            <div class="font-display text-[20px] font-600 mb-2">{{ $t('app.kurasi.aboutPlace') }}</div>
            <p class="text-[16px] md:text-[14px] text-ink-2 leading-[1.6] max-w-[68ch]">{{ place.longDesc || place.shortDesc }}</p>
          </div>
          <!-- good to know -->
          <div v-if="place.goodToKnow?.length" class="card p-[16px_18px]">
            <div class="flex items-center gap-2 mb-2"><i class="i-lucide-lightbulb text-warn-fg text-[16px]" /><div class="font-display text-[16px] font-600">{{ $t('app.kurasi.goodToKnow') }}</div></div>
            <div class="flex flex-col gap-[9px] mt-1">
              <div v-for="(g, i) in place.goodToKnow" :key="i" class="flex items-start gap-[10px] text-[14px] text-ink-2"><i class="i-lucide-check-circle-2 text-teal-600 text-[16px] shrink-0 mt-[1px]" /> <span>{{ g }}</span></div>
            </div>
          </div>
          <!-- tips -->
          <div v-if="place.tips?.length" class="card p-[16px_18px]">
            <div class="font-display text-[16px] font-600 mb-2">{{ $t('app.kurasi.tips') }}</div>
            <div class="flex flex-col gap-[9px]">
              <div v-for="(t, i) in place.tips" :key="i" class="flex items-start gap-[10px] text-[14px] text-ink-2"><i class="i-lucide-dot text-teal-600 text-[16px] shrink-0" /> <span>{{ t }}</span></div>
            </div>
          </div>
        </div>

        <!-- map -->
        <div class="card p-[16px_18px] h-fit md:sticky md:top-[calc(var(--topbar-h)+16px)]">
          <div class="font-display text-[16px] font-600 mb-1">{{ $t('app.kurasi.location') }}</div>
          <div class="text-[14px] text-ink-2 line-clamp-2 break-words" :title="place.area || place.destination.name">{{ place.area || place.destination.name }}</div>
          <!-- where it is, on our paper map -->
          <ClientOnly v-if="place.lat != null && place.lng != null">
            <MapsCanvas
              variant="paper"
              :pins="[{ id: place.id, at: [place.lng, place.lat] }]"
              :center="[place.lng, place.lat]"
              :zoom="14.5"
              :interactive="false"
              :label="$t('app.kurasi.mapOf', { name: place.name })"
              class="place-map mt-3"
            >
              <template #pin>
                <span class="place-pin" :style="{ background: placeTypeColor(place.type) }"><i :class="placeTypeIcon(place.type)" aria-hidden="true" /></span>
              </template>
            </MapsCanvas>
          </ClientOnly>
          <a :href="mapHref" target="_blank" rel="noopener" class="mt-3 block"><CoreButton variant="ghost" block class="!py-[11px] !text-[14px]"><i class="i-lucide-map text-[16px]" /> {{ $t('app.kurasi.seeInMaps') }}</CoreButton></a>
          <a v-if="place.url" :href="place.url" target="_blank" rel="noopener" class="mt-2 block"><CoreButton variant="ghost" block class="!py-[11px] !text-[14px]"><i class="i-lucide-external-link text-[16px]" /> {{ $t('app.kurasi.site') }}</CoreButton></a>
        </div>
      </div>

      <!-- mobile: keep the main action in thumb reach once the header buttons scroll away -->
      <div class="md:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t border-sand-line px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] flex items-center gap-3">
        <div class="flex-1 min-w-0">
          <div class="text-[14px] font-600 truncate">{{ place.name }}</div>
          <div v-if="place.priceText" class="money text-[12px] text-muted truncate">{{ place.priceText }}</div>
        </div>
        <CoreButton variant="primary" class="!px-[16px] !py-[11px] !text-[14px] shrink-0" @click="addToTrip(place)"><i class="i-lucide-plus text-[16px]" /> {{ $t('app.kurasi.addToTrip') }}</CoreButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.place-map { height: 200px; border-radius: 12px; box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .08); }
.place-pin { width: 34px; height: 34px; border-radius: 999px; display: grid; place-items: center; color: #fff; font-size: 16px; border: 3px solid #fff; box-shadow: 0 10px 18px -8px rgba(16, 38, 43, .7); }
</style>
