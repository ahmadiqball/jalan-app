<script setup lang="ts">
import type { RouteEn, Trip } from '~/types/domain'
import { routeUnits, setEnText } from '~/utils/route-i18n'

/**
 * "English" tab of the route editor: the route as a map of its page, the
 * Indonesian beside the English. English comes in through the AI round trip
 * (see utils/translate-file) or a hand edit; both write into `trip.en`, which
 * the page saves like any other route change.
 */
const props = defineProps<{ trip: Trip }>()
const trips = useTripsStore()

const units = computed(() => routeUnits(props.trip))
const target = computed(() => ({ type: 'rute' as const, ref: props.trip.id, name: props.trip.name }))

function write(fn: (en: RouteEn) => RouteEn) {
  const en = fn(structuredClone(toRaw(props.trip.en || {})))
  trips.updateTrip(props.trip.id, { en })
}
const setOne = (key: string, text: string, src: string) => write((en) => setEnText(en, key, text, src))
const applyAll = (entries: { key: string; text: string; src: string }[]) =>
  write((en) => entries.reduce((acc, e) => setEnText(acc, e.key, e.text, e.src), en))

const previewHref = computed(() => `/en/rute/${routeSlug(props.trip)}`)
</script>

<template>
  <AdminEnglishMap :units="units" :target="target" :preview-href="previewHref" @set="setOne" @apply="applyAll" />
</template>
