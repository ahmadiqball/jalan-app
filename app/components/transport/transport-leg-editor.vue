<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { KIND_ICON, legMissing, legPeople, legsOf, rideInfo, shortName, type Leg } from '~/utils/transport'

/** Who rides in what on one trip (a Transport activity). Used in the activity
 *  drawer and on the Transport tab, so both edit the same rides. */
const props = withDefaults(defineProps<{ trip: Trip; leg: Leg; compact?: boolean }>(), { compact: false })
const trips = useTripsStore()

const rides = computed(() => props.leg.act.rides || [])
const missing = computed(() => legMissing(props.trip, props.leg))
const onLeg = computed(() => legPeople(props.trip, props.leg))
const nameOf = (id: string) => props.trip.members.find((m) => m.id === id)?.name || '?'
const first = (id: string) => shortName(nameOf(id))

// people ticked in "belum dapat kendaraan", waiting to be seated
const picked = ref<string[]>([])
watch(missing, (m) => { picked.value = picked.value.filter((id) => m.includes(id)) })
function togglePick(id: string) {
  picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id]
}

const cards = computed(() =>
  rides.value.map((r) => {
    const info = rideInfo(props.trip, r)
    const free = info.seats == null ? Infinity : Math.max(0, info.seats - r.people.length)
    return { r, info, free, once: !r.vehicleId }
  }),
)
function seatHere(rideId: string) {
  trips.seatInRide(props.trip.id, props.leg.act.id, rideId, picked.value)
  picked.value = []
}

// the trip before this one that has rides, to copy its seating
const prevWithRides = computed(() => {
  const legs = legsOf(props.trip)
  const i = legs.findIndex((l) => l.act.id === props.leg.act.id)
  for (let j = i - 1; j >= 0; j--) if (legs[j]!.act.rides?.length) return legs[j]!
  return null
})
const prevLabel = computed(() => {
  const p = prevWithRides.value
  if (!p) return ''
  return `${props.trip.days[p.dayIdx]?.date || ''}${p.act.time ? ' ' + p.act.time : ''}`
})
function copyPrev() {
  const p = prevWithRides.value
  if (!p) return
  // only people on this trip keep their seats
  const here = new Set(onLeg.value)
  trips.copyRides(props.trip.id, props.leg.act.id, (p.act.rides || []).map((r) => ({ ...r, people: r.people.filter((x) => here.has(x)) })))
}

const adding = ref(false)
const addFor = computed(() => (picked.value.length ? picked.value : []))
function setNoRides(v: boolean) {
  trips.setActivityField(props.trip.id, props.leg.act.id, 'noRides', v || undefined)
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <!-- nobody needs arranging -->
    <div v-if="leg.act.noRides" class="flex items-center gap-2 rounded-field bg-sand-100 px-[12px] py-[9px] text-[13px] text-ink-2">
      <i class="i-lucide-users text-[15px] text-muted shrink-0" aria-hidden="true" />
      <span class="flex-1">Masing-masing atur sendiri</span>
      <button class="text-[13px] font-700 text-teal-700 hover:underline" @click="setNoRides(false)">Atur kendaraan</button>
    </div>

    <template v-else>
      <div v-for="c in cards" :key="c.r.id" class="rounded-[14px] border p-[9px_11px]" :class="c.once ? 'border-dashed border-sand-line3 bg-[#FCFBF7]' : 'border-sand-line bg-white'">
        <div class="flex items-center gap-2 min-w-0">
          <i :class="KIND_ICON[c.info.kind]" class="text-[15px] text-teal-700 shrink-0" aria-hidden="true" />
          <span class="text-[10.5px] font-800 tracking-[.05em] uppercase rounded-[6px] px-[6px] py-[2px] shrink-0" :class="c.once ? 'bg-sand-100 text-ink-2' : 'bg-teal-100 text-teal-700'">{{ c.info.tag }}</span>
          <input
            v-if="c.once"
            :value="c.r.name || ''"
            :placeholder="c.info.name"
            class="flex-1 min-w-0 bg-transparent outline-none text-[14px] font-700 border-b border-transparent focus:border-teal-600"
            :aria-label="'Nama ' + c.info.tag"
            @change="trips.updateRide(trip.id, leg.act.id, c.r.id, { name: ($event.target as HTMLInputElement).value })"
          >
          <b v-else class="flex-1 min-w-0 truncate text-[14px]">{{ c.info.name }}</b>
          <span v-if="c.info.seats != null" class="money text-[12px] font-700 shrink-0" :class="c.free ? 'text-muted' : 'text-teal-700'">{{ c.r.people.length }}/{{ c.info.seats }}</span>
          <button class="w-[26px] h-[26px] rounded-full flex items-center justify-center text-muted hover:text-warn-fg hover:bg-warn-bg shrink-0" :aria-label="'Hapus ' + c.info.name + ' dari perjalanan ini'" title="Hapus dari perjalanan ini" @click="trips.removeRide(trip.id, leg.act.id, c.r.id)">
            <i class="i-lucide-x text-[14px]" />
          </button>
        </div>
        <input
          v-if="c.once && !compact"
          :value="c.r.note || ''"
          placeholder="Catatan, mis. jam berangkat, kode booking"
          class="w-full mt-1 bg-transparent outline-none text-[12.5px] text-muted border-b border-transparent focus:border-teal-600"
          aria-label="Catatan"
          @change="trips.updateRide(trip.id, leg.act.id, c.r.id, { note: ($event.target as HTMLInputElement).value })"
        >
        <div v-else-if="c.once && c.r.note" class="text-[12px] text-muted mt-[2px] truncate">{{ c.r.note }}</div>
        <div class="flex flex-wrap gap-[5px] mt-2 pt-2 border-t border-dashed border-sand-line3">
          <button
            v-for="p in c.r.people"
            :key="p"
            class="group/ch inline-flex items-center gap-[5px] rounded-pill bg-sand-100 pl-[3px] pr-[9px] py-[2px] text-[12.5px] font-600 hover:bg-warn-bg"
            :title="'Keluarkan ' + nameOf(p)"
            :aria-label="'Keluarkan ' + nameOf(p) + ' dari ' + c.info.name"
            @click="trips.unseat(trip.id, leg.act.id, c.r.id, p)"
          >
            <CoreAvatar :name="nameOf(p)" :size="20" class="!bg-white" />
            {{ first(p) }}
            <i class="i-lucide-x text-[11px] text-muted opacity-0 group-hover/ch:opacity-100" aria-hidden="true" />
          </button>
          <button
            v-if="picked.length && c.free >= picked.length"
            class="inline-flex items-center gap-1 rounded-pill border-[1.5px] border-teal-600 bg-teal-100 text-teal-700 px-[10px] py-[2px] text-[12.5px] font-700"
            @click="seatHere(c.r.id)"
          >
            <i class="i-lucide-plus text-[12px]" aria-hidden="true" /> Masukkan {{ picked.length }} ke sini
          </button>
          <span v-else-if="c.info.seats != null && c.free > 0" class="inline-flex items-center rounded-pill border-[1.5px] border-dashed border-sand-line3 text-muted px-[9px] py-[2px] text-[12px]">{{ c.free }} kursi kosong</span>
          <span v-if="!c.r.people.length && !picked.length && c.info.seats == null" class="text-[12px] text-muted">Belum ada orang</span>
        </div>
      </div>

      <div v-if="missing.length" class="rounded-[14px] bg-warn-bg p-[10px_12px]">
        <div class="flex items-center gap-2 flex-wrap">
          <b class="text-[13.5px]">Belum dapat kendaraan ({{ missing.length }})</b>
          <span class="text-[12px] text-ink-2">{{ picked.length ? 'lalu pilih kendaraan di atas, atau tambah baru' : 'centang orangnya' }}</span>
        </div>
        <div class="flex flex-wrap gap-[5px] mt-2">
          <button
            v-for="p in missing"
            :key="p"
            class="inline-flex items-center gap-[5px] rounded-pill border-[1.5px] pl-[4px] pr-[9px] py-[2px] text-[12.5px] font-600 transition-colors"
            :class="picked.includes(p) ? 'border-teal-600 bg-teal-100 text-teal-700' : 'border-[#F1C3A6] bg-white'"
            :aria-pressed="picked.includes(p)"
            @click="togglePick(p)"
          >
            <span class="w-[15px] h-[15px] rounded-[5px] border-[1.5px] flex items-center justify-center" :class="picked.includes(p) ? 'bg-teal-600 border-teal-600 text-white' : 'border-sand-line3 bg-white'"><i v-if="picked.includes(p)" class="i-lucide-check text-[10px]" /></span>
            {{ first(p) }}
          </button>
          <button v-if="missing.length > 1 && picked.length < missing.length" class="text-[12.5px] font-700 text-teal-700 px-1 hover:underline" @click="picked = [...missing]">Semua</button>
        </div>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <button class="inline-flex items-center gap-[6px] rounded-pill bg-teal-100 text-teal-700 px-[13px] py-[7px] text-[13px] font-700 hover:bg-teal-deep" @click="adding = true">
          <i class="i-lucide-plus text-[14px]" aria-hidden="true" /> Transport{{ picked.length ? ` untuk ${picked.length} orang` : '' }}
        </button>
        <button v-if="!rides.length && prevWithRides" class="inline-flex items-center gap-[6px] rounded-pill border border-sand-line bg-white px-[13px] py-[7px] text-[13px] font-600 hover:border-teal-600" @click="copyPrev">
          <i class="i-lucide-copy text-[14px]" aria-hidden="true" /> Salin dari {{ prevLabel }}
        </button>
        <button v-if="!rides.length" class="text-[13px] font-600 text-muted hover:text-ink px-1" @click="setNoRides(true)">Tidak perlu diatur</button>
      </div>
    </template>

    <TransportAddRide v-model:open="adding" :trip="trip" :leg="leg" :people="addFor" @added="picked = []" />
  </div>
</template>
