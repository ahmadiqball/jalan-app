<script setup lang="ts">
import type { Place } from '~/types/guide'
import type { MapPin } from '~/components/maps/maps-canvas.vue'
import { PLACE_TYPES, areaGroups, placeTypeColor, placeTypeIcon, placeTypeLabel } from '~/utils/guide'
import { sizedPhoto } from '~/utils/route-book'

/**
 * Kurasi's place finder: the curated places as a list beside a real map, kept
 * in step. Hovering a row lifts its pin; picking a pin opens its postcard on
 * the map and brings its row into view. Filters (type, area) narrow both, and
 * the map flies to what's left.
 */
const props = defineProps<{ places: Place[], slug: string }>()
const type = defineModel<string>('type', { default: 'all' })
const localePath = useLocalePath()
const { open: addToTrip } = useAddToTrip()
const { t } = useI18n()
const route = useRoute()
const session = useSessionStore()
const { isSaved, toggle: toggleSaved, refresh: refreshSaved } = useSaved()
onMounted(refreshSaved)
function onSave(p: Place) {
  if (!session.authed) return navigateTo(localePath(`/masuk?next=${encodeURIComponent(route.fullPath)}`))
  toggleSaved('place', p.id)
}
const savedCount = computed(() => props.places.filter((p) => isSaved('place', p.id)).length)

const areas = computed(() => areaGroups(props.places.map((p) => p.area)))
const areaOf = (p: Place) => areas.value[props.places.indexOf(p)] || null
const areaList = computed(() => {
  const c = new Map<string, number>()
  for (const a of areas.value) if (a) c.set(a, (c.get(a) || 0) + 1)
  return [...c.entries()].sort((x, y) => y[1] - x[1])
})
const area = ref<string | null>(null)

const presentTypes = computed(() => PLACE_TYPES.filter((pt) => props.places.some((p) => p.type === pt.id)))
const featuredCount = computed(() => props.places.filter((p) => p.featured).length)
const typeCount = (id: string) => props.places.filter((p) => p.type === id).length

const shown = computed(() => props.places.filter((p) => {
  if (type.value === 'saved') { if (!isSaved('place', p.id)) return false }
  else if (type.value === 'featured' ? !p.featured : type.value !== 'all' && p.type !== type.value) return false
  return !area.value || areaOf(p) === area.value
}))
const located = computed(() => shown.value.filter((p) => p.lat != null && p.lng != null))
const unplaced = computed(() => shown.value.length - located.value.length)

const hover = ref<string | null>(null)
const sel = ref<string | null>(null)
const picked = computed(() => shown.value.find((p) => p.id === sel.value) || null)
watch(shown, (list) => { if (sel.value && !list.some((p) => p.id === sel.value)) sel.value = null })

const pins = computed<MapPin[]>(() => located.value.map((p, i) => ({
  id: p.id, at: [p.lng!, p.lat!], place: p, i,
  z: p.id === sel.value ? 5 : p.id === hover.value ? 4 : p.featured ? 2 : 1,
})))
const fit = computed<[number, number][]>(() => located.value.map((p) => [p.lng!, p.lat!]))

const rows = ref<Record<string, HTMLElement>>({})
function pick(id: string) {
  sel.value = sel.value === id ? null : id
  if (sel.value) rows.value[id]?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
const thumb = (p: Place) => (p.gallery?.[0] ? sizedPhoto(p.gallery[0], 330) : '')
const to = (p: Place) => localePath(`/kurasi/${props.slug}/${p.id}`)
</script>

<template>
  <div class="finder">
    <!-- filters -->
    <div class="flex flex-col gap-3">
      <div class="fscroll flex gap-2 sm:flex-wrap" role="group" :aria-label="$t('app.kurasi.typeFilter')">
        <button type="button" class="fchip" :aria-pressed="type === 'all'" @click="type = 'all'">{{ $t('app.kurasi.allCount', { n: places.length }) }}</button>
        <button v-if="savedCount || type === 'saved'" type="button" class="fchip" :aria-pressed="type === 'saved'" @click="type = 'saved'">
          <i class="i-lucide-bookmark text-[14px]" aria-hidden="true" /> {{ $t('app.kurasi.savedCount', { n: savedCount }) }}
        </button>
        <button v-if="featuredCount" type="button" class="fchip" :aria-pressed="type === 'featured'" @click="type = 'featured'">
          <i class="i-lucide-sparkles text-[14px]" aria-hidden="true" /> {{ $t('app.kurasi.featuredCount', { n: featuredCount }) }}
        </button>
        <button
          v-for="pt in presentTypes"
          :key="pt.id"
          type="button"
          class="fchip"
          :aria-pressed="type === pt.id"
          :style="{ '--c': placeTypeColor(pt.id) }"
          @click="type = pt.id"
        ><span class="fchip-dot" aria-hidden="true" /><i :class="pt.icon" class="text-[14px]" aria-hidden="true" /> {{ $t('app.kurasi.types.' + pt.id) }} ({{ typeCount(pt.id) }})</button>
      </div>
      <div v-if="areaList.length > 1" class="fscroll flex gap-2 sm:flex-wrap items-center" role="group" :aria-label="$t('app.kurasi.areaFilter')">
        <span class="text-[12px] font-800 uppercase tracking-[.1em] text-muted mr-1">{{ $t('app.kurasi.areas') }}</span>
        <button type="button" class="achip" :aria-pressed="!area" @click="area = null">{{ $t('app.kurasi.all') }}</button>
        <button v-for="[a, n] in areaList" :key="a" type="button" class="achip" :aria-pressed="area === a" @click="area = area === a ? null : a">{{ a }} <span class="opacity-60">{{ n }}</span></button>
      </div>
    </div>

    <div class="finder-grid">
      <!-- the list -->
      <div class="min-w-0">
        <p class="text-[13px] text-muted mb-3" aria-live="polite">
          {{ $t('app.kurasi.shownCount', { n: shown.length }, shown.length) }}<template v-if="unplaced > 0"> · {{ $t('app.kurasi.notOnMap', { n: unplaced }, unplaced) }}</template>
        </p>
        <ul v-if="shown.length" class="flex flex-col gap-3">
          <li
            v-for="p in shown"
            :key="p.id"
            :ref="(el) => { if (el) rows[p.id] = el as HTMLElement }"
            class="frow"
            :class="{ on: p.id === sel, hot: p.id === hover }"
            :style="{ '--c': placeTypeColor(p.type) }"
            @mouseenter="hover = p.id"
            @mouseleave="hover = null"
          >
            <button
              type="button"
              class="frow-save"
              :class="{ saved: isSaved('place', p.id) }"
              :aria-pressed="isSaved('place', p.id)"
              :aria-label="$t(isSaved('place', p.id) ? 'app.kurasi.unsaveAria' : 'app.kurasi.saveAria', { name: p.name })"
              @click="onSave(p)"
            >
              <i :class="isSaved('place', p.id) ? 'i-lucide-bookmark-check' : 'i-lucide-bookmark'" class="text-[16px]" aria-hidden="true" />
            </button>
            <span class="frow-thumb" aria-hidden="true">
              <img v-if="thumb(p)" :src="thumb(p)" alt="" loading="lazy">
              <i v-else :class="placeTypeIcon(p.type)" />
            </span>
            <span class="min-w-0 flex flex-col gap-1">
              <NuxtLink :to="to(p)" class="frow-name">{{ p.name }}</NuxtLink>
              <span class="flex items-center gap-2 text-[12px] text-muted min-w-0">
                <span class="frow-type"><i :class="placeTypeIcon(p.type)" aria-hidden="true" />{{ $t('app.kurasi.types.' + p.type, placeTypeLabel(p.type)) }}</span>
                <span v-if="areaOf(p)" class="truncate">{{ areaOf(p) }}</span>
                <i v-if="p.featured" class="i-lucide-sparkles text-teal-700 shrink-0" :title="$t('app.kurasi.featured')" />
              </span>
              <span v-if="p.shortDesc" class="frow-desc text-[13.5px] text-ink-2 leading-snug line-clamp-2">{{ p.shortDesc }}</span>
              <span class="flex items-center gap-2 mt-1 flex-wrap">
                <span v-if="p.priceText" class="money text-[13px] font-700 text-ink">{{ p.priceText }}</span>
                <button v-if="p.lat != null" type="button" class="frow-btn" :aria-label="$t('app.kurasi.showOnMap', { name: p.name })" @click="pick(p.id)">
                  <i class="i-lucide-map-pin text-[14px]" aria-hidden="true" /><span class="hidden sm:inline">{{ $t('app.kurasi.onMap') }}</span>
                </button>
                <button type="button" class="frow-btn primary ml-auto" :aria-label="$t('app.kurasi.addAria', { name: p.name })" @click="addToTrip(p)">
                  <i class="i-lucide-plus text-[14px]" aria-hidden="true" /><span class="hidden sm:inline">{{ $t('app.kurasi.add') }}</span>
                </button>
              </span>
            </span>
          </li>
        </ul>
        <div v-else class="card p-10 text-center text-muted text-[14px]">{{ $t('app.kurasi.emptyType') }}</div>
      </div>

      <!-- the map -->
      <div class="finder-map">
        <ClientOnly>
          <MapsCanvas
            variant="paper"
            :pins="pins"
            :fit="fit"
            :pad="60"
            :max-zoom="15.5"
            :label="t('app.kurasi.mapAria')"
            class="absolute inset-0"
          >
            <template #pin="{ pin }">
              <button
                type="button"
                class="fpin pin-drop"
                :class="{ on: pin.id === sel, hot: pin.id === hover }"
                :style="{ '--c': placeTypeColor((pin.place as Place).type), '--d': Math.min(pin.i as number, 16) * 45 + 'ms' }"
                :aria-label="(pin.place as Place).name"
                :aria-pressed="pin.id === sel"
                @click="pick(pin.id)"
                @mouseenter="hover = pin.id"
                @mouseleave="hover = null"
              >
                <i :class="placeTypeIcon((pin.place as Place).type)" aria-hidden="true" />
                <span class="fpin-tag">{{ (pin.place as Place).name }}</span>
              </button>
            </template>
          </MapsCanvas>
        </ClientOnly>

        <!-- the picked place, as a postcard on the map -->
        <Transition name="card">
          <div v-if="picked" :key="picked.id" class="fcard" :style="{ '--c': placeTypeColor(picked.type) }">
            <button type="button" class="fcard-x" :aria-label="$t('app.kurasi.closeCard')" @click="sel = null"><i class="i-lucide-x" aria-hidden="true" /></button>
            <span v-if="thumb(picked)" class="fcard-photo"><img :src="sizedPhoto(picked.gallery![0], 500)" alt=""></span>
            <span class="fcard-stamp" aria-hidden="true"><i :class="placeTypeIcon(picked.type)" /></span>
            <div class="p-[14px_16px_16px]">
              <div class="text-[11px] font-800 uppercase tracking-[.1em]" :style="{ color: placeTypeColor(picked.type) }">{{ $t('app.kurasi.types.' + picked.type, placeTypeLabel(picked.type)) }}<template v-if="areaOf(picked)"> · {{ areaOf(picked) }}</template></div>
              <div class="font-display text-[20px] font-700 leading-tight mt-1">{{ picked.name }}</div>
              <p v-if="picked.shortDesc" class="text-[13.5px] text-ink-2 leading-snug mt-2 line-clamp-3">{{ picked.shortDesc }}</p>
              <div class="flex items-center gap-2 mt-3">
                <NuxtLink :to="to(picked)" class="frow-btn">{{ $t('app.kurasi.seePlace') }} <i class="i-lucide-arrow-right text-[14px]" aria-hidden="true" /></NuxtLink>
                <button
                  type="button"
                  class="frow-btn ml-auto"
                  :class="{ saved: isSaved('place', picked.id) }"
                  :aria-pressed="isSaved('place', picked.id)"
                  :aria-label="$t(isSaved('place', picked.id) ? 'app.kurasi.unsaveAria' : 'app.kurasi.saveAria', { name: picked.name })"
                  @click="onSave(picked)"
                >
                  <i :class="isSaved('place', picked.id) ? 'i-lucide-bookmark-check' : 'i-lucide-bookmark'" class="text-[14px]" aria-hidden="true" />
                </button>
                <button type="button" class="frow-btn primary" @click="addToTrip(picked)"><i class="i-lucide-plus text-[14px]" aria-hidden="true" /> {{ $t('app.kurasi.add') }}</button>
              </div>
            </div>
          </div>
        </Transition>
      </div>
    </div>
  </div>
</template>

<style scoped>
.finder { display: flex; flex-direction: column; gap: 18px; }
.finder-grid { display: grid; gap: 22px; }
.finder-map { position: relative; order: -1; height: 340px; border-radius: 20px; overflow: hidden; box-shadow: 0 24px 40px -30px rgba(16, 38, 43, .6), inset 0 0 0 1px rgba(16, 38, 43, .08); background: #FBFAF5; }
@media (min-width: 1024px) {
  .finder-grid { grid-template-columns: minmax(0, 440px) minmax(0, 1fr); align-items: start; }
  .finder-map { order: 0; position: sticky; top: calc(var(--topbar-h) + 64px); height: calc(100dvh - var(--topbar-h) - 96px); min-height: 460px; }
}

.fchip, .achip { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 14px; border-radius: 999px; font-size: 14px; font-weight: 600; background: #fff; color: #33474C; box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .12); transition: background .15s, color .15s, box-shadow .15s; }
.fchip:hover, .achip:hover { box-shadow: inset 0 0 0 1.5px #0E6E76; }
.fchip[aria-pressed='true'] { background: #10262B; color: #fff; box-shadow: none; }
.fchip-dot { width: 8px; height: 8px; border-radius: 999px; background: var(--c); }
.achip { min-height: 34px; font-size: 13px; padding: 0 12px; background: transparent; }
.achip[aria-pressed='true'] { background: #DEEEEC; color: #0A4F55; box-shadow: inset 0 0 0 1.5px #0E6E76; }

.frow { position: relative; display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 14px; padding: 12px; background: #fff; border-radius: 16px; box-shadow: 0 14px 26px -24px rgba(16, 38, 43, .6), inset 0 0 0 1px rgba(16, 38, 43, .06); transition: box-shadow .2s, translate .2s; scroll-margin: calc(var(--topbar-h) + 80px) 0 400px; }
.frow::before { content: ''; position: absolute; left: 0; top: 14px; bottom: 14px; width: 3px; border-radius: 0 3px 3px 0; background: var(--c); opacity: 0; transition: opacity .2s; }
.frow.hot, .frow.on { box-shadow: 0 18px 30px -22px rgba(16, 38, 43, .7), inset 0 0 0 1.5px var(--c); }
.frow.on::before, .frow.hot::before { opacity: 1; }
.frow-thumb { width: 84px; height: 84px; border-radius: 10px; overflow: hidden; display: grid; place-items: center; background: color-mix(in srgb, var(--c) 14%, #fff); color: var(--c); font-size: 26px; }
.frow-thumb img { width: 100%; height: 100%; object-fit: cover; }
.frow-name { font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 17px; font-weight: 700; line-height: 1.2; color: #10262B; }
.frow-name:hover { color: inherit; text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; }
.frow-type { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; color: var(--c); white-space: nowrap; }
.frow-btn { display: inline-flex; align-items: center; gap: 5px; min-height: 34px; padding: 0 12px; border-radius: 999px; font-size: 13px; font-weight: 700; color: #0A4F55; box-shadow: inset 0 0 0 1.5px rgba(14, 110, 118, .35); transition: background .15s, color .15s; }
.frow-btn:hover { background: #DEEEEC; }
.frow .frow-name { padding-right: 34px; }
.frow-save { position: absolute; top: 8px; right: 8px; z-index: 2; width: 34px; height: 34px; border-radius: 999px; display: grid; place-items: center; color: #5E6E71; transition: background .15s, color .15s; }
.frow-save:hover { background: #F2EEE4; color: #10262B; }
.frow-save.saved { background: #10262B; color: #F6C453; }
.frow-btn.saved { background: #10262B; color: #F6C453; box-shadow: none; }
.frow-btn.saved:hover { background: #10262B; }
.frow-btn.primary { background: #0E6E76; color: #fff; box-shadow: none; }
.frow-btn.primary:hover { background: #0A4F55; }

/* phones: each chip group is one row you swipe, so the map stays near the top */
@media (max-width: 639px) {
  .fscroll { overflow-x: auto; scrollbar-width: none; margin: 0 -20px; padding: 2px 20px; scroll-padding: 0 20px; }
  .fscroll::-webkit-scrollbar { display: none; }
  .fscroll > * { flex: none; white-space: nowrap; }
}
.fpin { position: relative; width: 30px; height: 30px; border-radius: 999px; display: grid; place-items: center; background: var(--c); color: #fff; font-size: 14px; border: 2.5px solid #fff; box-shadow: 0 8px 14px -6px rgba(16, 38, 43, .7); cursor: pointer; transition: scale .2s cubic-bezier(.2, 1.4, .4, 1); }
.fpin.hot, .fpin.on, .fpin:hover, .fpin:focus-visible { scale: 1.3; }
.fpin.on { border-color: #F6C453; }
.fpin:focus-visible { outline: 3px solid #10262B; outline-offset: 2px; }
.fpin-tag { position: absolute; left: 50%; bottom: calc(100% + 6px); translate: -50% 0; scale: .77; transform-origin: 50% 100%; white-space: nowrap; background: #fff; color: #10262B; font-size: 12px; font-weight: 700; border-radius: 999px; padding: 3px 10px; box-shadow: 0 8px 18px -8px rgba(0, 0, 0, .5); opacity: 0; transition: opacity .15s; pointer-events: none; }
.fpin.hot .fpin-tag, .fpin:hover .fpin-tag, .fpin:focus-visible .fpin-tag { opacity: 1; }

.fcard { position: absolute; z-index: 3; left: 14px; bottom: 14px; width: min(300px, calc(100% - 28px)); background: #fff; border-radius: 10px; box-shadow: 0 30px 50px -24px rgba(16, 38, 43, .7); overflow: hidden; rotate: -1deg; }
.fcard::before { content: ''; position: absolute; inset: 0; border: 6px solid #fff; border-radius: 10px; pointer-events: none; z-index: 1; }
.fcard-photo { display: block; height: 130px; }
.fcard-photo img { width: 100%; height: 100%; object-fit: cover; }
.fcard-stamp { position: absolute; top: 12px; right: 48px; z-index: 2; width: 34px; height: 40px; display: grid; place-items: center; background: #fff; color: var(--c); font-size: 18px; border: 2px dashed var(--c); border-radius: 4px; rotate: 6deg; }
.fcard-x { position: absolute; top: 10px; right: 10px; z-index: 2; width: 32px; height: 32px; border-radius: 999px; display: grid; place-items: center; background: rgba(255, 255, 255, .92); color: #10262B; box-shadow: 0 6px 14px -8px rgba(0, 0, 0, .5); }
.card-enter-active { transition: opacity .25s, transform .45s cubic-bezier(.2, 1.2, .4, 1); }
.card-leave-active { transition: opacity .15s, transform .2s; }
.card-enter-from { opacity: 0; transform: translateY(24px) rotate(-4deg); }
.card-leave-to { opacity: 0; transform: translateY(10px); }
/* phones: a slimmer row (smaller photo, one line of description, icon buttons) so the list doesn't run for screens */
@media (max-width: 639px) {
  .frow { grid-template-columns: 64px minmax(0, 1fr); gap: 12px; padding: 10px; }
  .frow-thumb { width: 64px; height: 64px; font-size: 22px; }
  .frow-name { font-size: 16px; }
  .frow-desc { -webkit-line-clamp: 1; font-size: 13px; }
  .frow-btn { min-height: 34px; min-width: 34px; padding: 0 9px; justify-content: center; }
}
@media (prefers-reduced-motion: reduce) { .card-enter-active, .card-leave-active, .frow, .fpin { transition: none; } }
</style>
