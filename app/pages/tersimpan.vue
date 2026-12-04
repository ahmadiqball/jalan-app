<script setup lang="ts">
import type { Destination, Place } from '~/types/guide'
import type { MapPin } from '~/components/maps/maps-canvas.vue'
import { placeTypeColor, placeTypeIcon, placeTypeLabel } from '~/utils/guide'
import { sizedPhoto } from '~/utils/route-book'

/**
 * Tersimpan: what you bookmarked in Kurasi Kelana, pinned on one map and
 * grouped by destination, so it reads like a pinboard for your next trip.
 * Unsaving is one tap; adding a place to a trip is right there.
 */
const { t } = useI18n()
useHead({ title: () => t('app.saved.title') + ' · Kelana' })
const localePath = useLocalePath()
const { data, refresh, toggle } = useSaved()
const { open: addToTrip } = useAddToTrip()
onMounted(refresh)

type SavedPlace = Place & { destinationSlug?: string, destinationName?: string }
const empty = computed(() => !data.value.guides.length && !data.value.places.length)

// one group per destination: the saved destination itself (if saved) and its saved places
const groups = computed(() => {
  const by = new Map<string, { slug: string, name: string, dest?: Destination, places: SavedPlace[] }>()
  for (const d of data.value.guides) by.set(d.slug, { slug: d.slug, name: d.name, dest: d, places: [] })
  for (const p of data.value.places as SavedPlace[]) {
    const slug = p.destinationSlug || ''
    const g = by.get(slug) || { slug, name: p.destinationName || slug, places: [] }
    g.places.push(p)
    by.set(slug, g)
  }
  return [...by.values()]
})

const hot = ref<string | null>(null)
const pins = computed<MapPin[]>(() => (data.value.places as SavedPlace[]).filter((p) => p.lat != null).map((p, i) => ({ id: p.id, at: [p.lng!, p.lat!], p, i, z: hot.value === p.id ? 4 : 2 })))
const fit = computed<[number, number][]>(() => pins.value.map((p) => p.at))
</script>

<template>
  <div class="flex-1 w-full max-w-[1200px] mx-auto p-[30px_20px_72px] md:p-[30px_32px_80px] flex flex-col gap-7 anim-rise">
    <header class="app-sky pb-1">
      <h1 class="font-display text-[32px] sm:text-[40px] font-700 tracking-[-.02em] leading-[1.1]">{{ $t('app.saved.title') }}</h1>
      <p class="text-[16px] text-ink-2 mt-[5px] max-w-[56ch]">{{ $t('app.saved.sub') }}</p>
    </header>

    <ClientOnly>
      <!-- nothing yet: an empty pinboard with one note on it -->
      <div v-if="empty" class="sv-empty">
        <div class="sv-note">
          <span class="sv-pin" aria-hidden="true" />
          <i class="i-lucide-bookmark text-[26px]" aria-hidden="true" />
          <h2 class="font-display text-[22px] font-700 mt-2">{{ $t('app.saved.emptyTitle') }}</h2>
          <p class="text-[15px] text-ink-2 mt-2 leading-[1.5]">{{ $t('app.saved.emptyBody') }}</p>
          <NuxtLink :to="localePath('/kurasi')" class="mt-5 inline-block"><CoreButton variant="primary">{{ $t('app.saved.explore') }}</CoreButton></NuxtLink>
        </div>
      </div>

      <div v-else class="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start">
        <!-- the pinboard map -->
        <div v-if="pins.length" class="lg:sticky lg:top-[calc(var(--topbar-h)+16px)] order-first lg:order-last">
          <MapsCanvas variant="paper" :pins="pins" :fit="fit" :pad="{ top: 50, bottom: 40, left: 40, right: 64 }" :max-zoom="14" :label="$t('app.saved.mapAria')" class="sv-map">
            <template #pin="{ pin }">
              <NuxtLink
                :to="localePath(`/kurasi/${(pin.p as SavedPlace).destinationSlug}/${pin.id}`)"
                class="sv-mpin pin-drop"
                :class="{ hot: hot === pin.id }"
                :style="{ '--c': placeTypeColor((pin.p as SavedPlace).type), '--d': Math.min(pin.i as number, 12) * 60 + 'ms' }"
                :aria-label="(pin.p as SavedPlace).name"
                @mouseenter="hot = pin.id"
                @mouseleave="hot = null"
              ><i :class="placeTypeIcon((pin.p as SavedPlace).type)" aria-hidden="true" /><span class="sv-mtag">{{ (pin.p as SavedPlace).name }}</span></NuxtLink>
            </template>
          </MapsCanvas>
        </div>

        <!-- by destination -->
        <div class="flex flex-col gap-8">
          <section v-for="g in groups" :key="g.slug" :aria-labelledby="'sv-' + g.slug">
            <div class="sv-dest">
              <span v-if="g.dest?.cardImage || g.dest?.heroImage" class="sv-dest-img"><img :src="g.dest.cardImage || g.dest.heroImage" alt=""></span>
              <div class="min-w-0 flex-1">
                <h2 :id="'sv-' + g.slug" class="font-display text-[24px] font-700 leading-tight">
                  <NuxtLink :to="localePath(`/kurasi/${g.slug}`)" class="text-ink hover:text-ink hover:underline underline-offset-4">{{ g.name }}</NuxtLink>
                </h2>
                <p class="text-[13px] text-muted font-600 mt-[2px]">{{ $t('app.saved.placeCount', { n: g.places.length }, g.places.length) }}</p>
              </div>
              <button
                v-if="g.dest"
                type="button"
                class="sv-un"
                :aria-label="$t('app.kurasi.unsaveAria', { name: g.name })"
                @click="toggle('guide', g.dest.id)"
              ><i class="i-lucide-bookmark-check" aria-hidden="true" /></button>
            </div>
            <ul v-if="g.places.length" class="flex flex-col gap-3 mt-3">
              <li
                v-for="p in g.places"
                :key="p.id"
                class="sv-row"
                :class="{ hot: hot === p.id }"
                :style="{ '--c': placeTypeColor(p.type) }"
                @mouseenter="hot = p.id"
                @mouseleave="hot = null"
              >
                <span class="sv-thumb" aria-hidden="true"><img v-if="p.gallery?.[0]" :src="sizedPhoto(p.gallery[0], 200)" alt="" loading="lazy"><i v-else :class="placeTypeIcon(p.type)" /></span>
                <span class="min-w-0 flex flex-col gap-[3px]">
                  <NuxtLink :to="localePath(`/kurasi/${p.destinationSlug}/${p.id}`)" class="sv-name">{{ p.name }}</NuxtLink>
                  <span class="text-[12.5px] text-muted truncate"><span class="font-700" :style="{ color: placeTypeColor(p.type) }">{{ $t('app.kurasi.types.' + p.type, placeTypeLabel(p.type)) }}</span><template v-if="p.area"> · {{ p.area }}</template></span>
                  <span v-if="p.priceText" class="text-[13px] font-700 tabular-nums">{{ p.priceText }}</span>
                </span>
                <span class="flex flex-col sm:flex-row gap-2 items-end sm:items-center">
                  <button type="button" class="sv-un" :aria-label="$t('app.kurasi.unsaveAria', { name: p.name })" @click="toggle('place', p.id)"><i class="i-lucide-bookmark-check" aria-hidden="true" /></button>
                  <button type="button" class="sv-add" :aria-label="$t('app.kurasi.addAria', { name: p.name })" @click="addToTrip(p)"><i class="i-lucide-plus text-[14px]" aria-hidden="true" /><span class="hidden sm:inline">{{ $t('app.kurasi.add') }}</span></button>
                </span>
              </li>
            </ul>
            <p v-else class="text-[14px] text-muted mt-3">{{ $t('app.saved.destOnly') }}</p>
          </section>
        </div>
      </div>

      <template #fallback><SkeletonCards :count="3" /></template>
    </ClientOnly>
  </div>
</template>

<style scoped>
.sv-empty { display: grid; place-items: center; padding: 40px 0 20px; }
.sv-note { position: relative; max-width: 400px; text-align: center; background: #FFE9A8; padding: 38px 30px 30px; rotate: -1.5deg; border-radius: 2px 2px 16px 2px; box-shadow: 0 30px 40px -30px rgba(16, 38, 43, .7); color: #10262B; }
.sv-pin { position: absolute; top: -9px; left: 50%; width: 20px; height: 20px; margin-left: -10px; border-radius: 999px; background: #F0713A; box-shadow: inset -3px -3px 0 rgba(0, 0, 0, .18), 0 6px 8px -4px rgba(0, 0, 0, .5); }
.sv-map { height: clamp(220px, 34vh, 300px); border-radius: 20px; box-shadow: 0 24px 40px -30px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .08); }
.sv-mpin { position: relative; width: 32px; height: 32px; border-radius: 999px; display: grid; place-items: center; background: var(--c); color: #fff; font-size: 15px; border: 2.5px solid #fff; box-shadow: 0 8px 14px -6px rgba(16, 38, 43, .7); transition: scale .2s; }
.sv-mpin:hover, .sv-mpin.hot { scale: 1.25; color: #fff; }
.sv-mtag { position: absolute; left: 50%; bottom: calc(100% + 6px); translate: -50% 0; white-space: nowrap; background: #fff; color: #10262B; font-size: 12px; font-weight: 700; border-radius: 999px; padding: 3px 10px; box-shadow: 0 8px 18px -8px rgba(0, 0, 0, .5); opacity: 0; transition: opacity .15s; pointer-events: none; }
.sv-mpin:hover .sv-mtag, .sv-mpin.hot .sv-mtag { opacity: 1; }
.sv-dest { display: flex; align-items: center; gap: 14px; padding-bottom: 12px; border-bottom: 2px dashed #E8E1D0; }
.sv-dest-img { width: 64px; height: 64px; flex: none; padding: 3px 3px 8px; background: #fff; border-radius: 3px; rotate: -4deg; box-shadow: 0 10px 18px -12px rgba(16, 38, 43, .7); }
.sv-dest-img img { width: 100%; height: 100%; object-fit: cover; }
.sv-row { display: grid; grid-template-columns: 64px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px; background: #fff; border-radius: 14px; box-shadow: 0 14px 24px -22px rgba(16, 38, 43, .7), inset 0 0 0 1px rgba(16, 38, 43, .06); transition: box-shadow .2s; }
.sv-row.hot { box-shadow: 0 14px 24px -22px rgba(16, 38, 43, .7), inset 0 0 0 2px var(--c); }
.sv-thumb { width: 64px; height: 64px; border-radius: 10px; overflow: hidden; display: grid; place-items: center; background: var(--c); color: #fff; font-size: 20px; }
.sv-thumb img { width: 100%; height: 100%; object-fit: cover; }
.sv-name { font-weight: 700; font-size: 15px; color: #10262B; line-height: 1.25; }
.sv-name:hover { color: #10262B; text-decoration: underline; text-underline-offset: 3px; }
.sv-un { width: 38px; height: 38px; flex: none; border-radius: 999px; display: grid; place-items: center; font-size: 17px; background: #10262B; color: #F6C453; transition: opacity .15s; }
.sv-un:hover { opacity: .85; }
.sv-add { display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 38px; min-width: 38px; padding: 0 12px; border-radius: 999px; font-size: 13px; font-weight: 700; color: #fff; background: #0E6E76; transition: background .15s; }
.sv-add:hover { background: #0A4F55; }
@media (max-width: 639px) { .sv-add { padding: 0; } }
@media (min-width: 1024px) { .sv-map { height: clamp(300px, 52vh, 560px); } }
</style>
