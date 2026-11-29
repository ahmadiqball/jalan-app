<script setup lang="ts">
import { placeTypeToCat, placeTypeLabel, placeTypeIcon, parsePriceText, placeToActivity } from '~/utils/guide'
import { tone } from '~/utils/categories'

const { place, close } = useAddToTrip()
const trips = useTripsStore()
const session = useSessionStore()
const { flash } = useToast()
const { canEdit } = useTripAccess()
const localePath = useLocalePath()
const route = useRoute()
const { t } = useI18n()

const open = computed({ get: () => !!place.value, set: (v: boolean) => { if (!v) close() } })

const editableTrips = computed(() => trips.userTrips.filter((t) => canEdit(t)))
const selectedTripId = ref('')
const selectedDay = ref(0)
const time = ref('')
const note = ref('')
const cost = ref(0)

const selectedTrip = computed(() => trips.byId(selectedTripId.value))
// warn (don't block) when this place is already on the chosen day
const alreadyOnDay = computed(() => !!place.value && !!selectedTrip.value?.days[selectedDay.value]?.acts.some((a) => a.guidePlaceId === place.value!.id || a.title === place.value!.name))
const tripOptions = computed(() => editableTrips.value.map((t) => ({ value: t.id, label: t.name })))

// reset the form each time the modal opens
watch(place, (p) => {
  if (!p) return
  selectedTripId.value = editableTrips.value[0]?.id || ''
  selectedDay.value = 0
  time.value = ''
  note.value = ''
  cost.value = parsePriceText(p.priceText)
})
watch(selectedTripId, () => { selectedDay.value = 0 })

function confirm() {
  const p = place.value
  if (!p || !selectedTripId.value) return
  // same mapping as the route editor, so the map pin (place_id) comes along too
  trips.addActivity(selectedTripId.value, selectedDay.value, {
    ...placeToActivity(p, { time: time.value }),
    cost: cost.value || 0,
    note: note.value.trim(),
  })
  const dayLabel = selectedTrip.value?.days[selectedDay.value]?.date || 'trip'
  flash(t('app.kurasi.dlgAdded', { name: p.name, day: dayLabel }))
  close()
}

const loginLink = computed(() => localePath(`/masuk?next=${encodeURIComponent(route.fullPath)}`))
</script>

<template>
  <CoreDialog v-if="place" v-model:open="open" side="center" :width="440" :title="$t('app.kurasi.dlgTitle')">
    <div class="flex flex-col gap-4">
      <!-- place summary -->
      <div class="flex items-center gap-3 bg-paper rounded-field p-[11px_13px]">
        <div
          class="w-[44px] h-[44px] rounded-[11px] bg-cover bg-center shrink-0 flex items-center justify-center"
          :style="place.gallery && place.gallery[0] ? { backgroundImage: `url('${place.gallery[0]}')` } : { background: tone(placeTypeToCat(place.type))[0] }"
        >
          <i v-if="!(place.gallery && place.gallery[0])" :class="placeTypeIcon(place.type)" class="text-[20px]" :style="{ color: tone(placeTypeToCat(place.type))[1] }" />
        </div>
        <div class="min-w-0">
          <div class="font-600 text-[14.5px] truncate">{{ place.name }}</div>
          <div class="text-[12.5px] text-muted truncate">{{ $t('app.kurasi.types.' + place.type, placeTypeLabel(place.type)) }}<span v-if="place.area"> · {{ place.area }}</span></div>
        </div>
      </div>

      <!-- not signed in -->
      <div v-if="!session.authed" class="flex flex-col gap-3 items-center text-center py-2">
        <div class="text-[13.5px] text-ink-2">{{ $t('app.kurasi.dlgLogin') }}</div>
        <NuxtLink :to="loginLink" @click="close"><CoreButton variant="primary">{{ $t('app.kurasi.dlgLoginCta') }}</CoreButton></NuxtLink>
      </div>

      <!-- no editable trips -->
      <div v-else-if="!editableTrips.length" class="flex flex-col gap-3 items-center text-center py-2">
        <div class="text-[13.5px] text-ink-2">{{ $t('app.kurasi.dlgNoTrips') }}</div>
        <NuxtLink :to="localePath('/beranda')" @click="close"><CoreButton variant="primary">{{ $t('app.kurasi.dlgHome') }}</CoreButton></NuxtLink>
      </div>

      <template v-else>
        <!-- 1 · trip -->
        <label class="flex flex-col gap-[7px]">
          <span class="text-[12.5px] font-600 text-ink-2">{{ $t('app.kurasi.dlgTrip') }}</span>
          <CoreSelect v-model="selectedTripId" :options="tripOptions" />
        </label>

        <!-- 2 · day -->
        <fieldset v-if="selectedTrip" class="flex flex-col gap-[7px] border-0 p-0 m-0 min-w-0">
          <legend class="text-[12.5px] font-600 text-ink-2 mb-[7px]">{{ $t('app.kurasi.dlgDay') }}</legend>
          <div class="flex flex-col gap-[6px] max-h-[220px] overflow-y-auto">
            <label
              v-for="(d, i) in selectedTrip.days"
              :key="i"
              class="flex items-center gap-3 rounded-field border px-[13px] py-[10px] text-left transition-colors cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-teal-600"
              :class="selectedDay === i ? 'border-teal-600 bg-teal-100' : 'border-sand-line2 hover:border-teal-600'"
            >
              <input v-model="selectedDay" type="radio" name="add-to-trip-day" :value="i" class="sr-only">
              <span aria-hidden="true" class="w-[16px] h-[16px] rounded-full border-[2px] shrink-0 flex items-center justify-center" :class="selectedDay === i ? 'border-teal-600' : 'border-sand-line3'">
                <span v-if="selectedDay === i" class="w-[8px] h-[8px] rounded-full bg-teal-600" />
              </span>
              <span class="flex-1 min-w-0">
                <span class="block money text-[12px] text-muted leading-none">{{ d.date }}</span>
                <span class="block text-[13.5px] font-600 truncate">{{ d.title && d.title !== 'Belum diberi nama' ? d.title : $t('app.kurasi.dlgDayN', { n: i + 1 }) }}</span>
              </span>
              <span class="text-[12px] text-muted shrink-0">{{ $t('app.kurasi.dlgActs', { n: d.acts.length }, d.acts.length) }}</span>
            </label>
          </div>
          <p v-if="alreadyOnDay" class="text-[12.5px] text-warn-fg flex items-center gap-[6px]" role="status">
            <i class="i-lucide-info text-[14px]" aria-hidden="true" /> {{ $t('app.kurasi.dlgAlready') }}
          </p>
        </fieldset>

        <!-- 3 · cost, time + note -->
        <label class="flex flex-col gap-[7px]">
          <span class="text-[12.5px] font-600 text-ink-2">{{ $t('app.kurasi.dlgCost') }}</span>
          <CoreMoneyInput v-model="cost" input-class="field money !py-[9px]" />
          <span v-if="place.priceText" class="text-[12px] text-muted">{{ $t('app.kurasi.dlgCostFrom', { price: place.priceText }) }}</span>
        </label>
        <div class="grid grid-cols-2 gap-3 items-end">
          <label class="flex flex-col gap-[7px]"><span class="text-[12.5px] font-600 text-ink-2">{{ $t('app.kurasi.dlgTime') }}</span><CoreTimeInput v-model="time" /></label>
          <label class="flex flex-col gap-[7px]"><span class="text-[12.5px] font-600 text-ink-2">{{ $t('app.kurasi.dlgNote') }}</span><input v-model="note" :placeholder="$t('app.kurasi.dlgNotePh')" class="field !py-[9px]"></label>
        </div>
      </template>
    </div>

    <template v-if="session.authed && editableTrips.length" #footer>
      <div class="flex justify-end gap-3">
        <CoreButton variant="ghost" class="!px-[16px] !py-[10px] !text-[13.5px]" @click="close">{{ $t('app.kurasi.dlgCancel') }}</CoreButton>
        <CoreButton variant="primary" class="!px-[18px] !py-[10px] !text-[13.5px]" :disabled="!selectedTripId" @click="confirm">
          {{ $t('app.kurasi.dlgAdd') }}
        </CoreButton>
      </div>
    </template>
  </CoreDialog>
</template>
