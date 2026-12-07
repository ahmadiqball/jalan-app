<script setup lang="ts">
import type { Trip, Vehicle } from '~/types/domain'
import {
  KIND_ICON, legMissing, legPeople, legsOf, missingCount, peopleByFirstLeg, personOnLeg, rideInfo, rideTint, vehicleDays, type Leg,
} from '~/utils/transport'

/** The whole trip's transport on one page: per person (who rides what on each
 *  trip, earliest first) and per trip (the vehicles and seats). Trips are the
 *  Transport activities in Hari, so both pages edit the same thing. */
const props = defineProps<{ trip: Trip }>()
const trips = useTripsStore()
const ui = useUiStore()
const { confirm } = useConfirm()
const { flash } = useToast()

const view = useQueryTab(['orang', 'perjalanan'] as const, 'orang', 'lihat')
const legs = computed(() => legsOf(props.trip))
const people = computed(() => peopleByFirstLeg(props.trip, legs.value))
const gaps = computed(() => missingCount(props.trip, legs.value))
const dayLabel = (i: number) => `Hari ${i + 1}${props.trip.days[i]?.date && !/^Hari /.test(props.trip.days[i]!.date) ? ' · ' + props.trip.days[i]!.date : ''}`

// column groups: one per day that has trips
const dayGroups = computed(() => {
  const out: { dayIdx: number; n: number }[] = []
  for (const l of legs.value) {
    const last = out[out.length - 1]
    if (last && last.dayIdx === l.dayIdx) last.n++
    else out.push({ dayIdx: l.dayIdx, n: 1 })
  }
  return out
})
const firstOfDay = (i: number) => i === 0 || legs.value[i - 1]!.dayIdx !== legs.value[i]!.dayIdx
const route = (l: Leg) => `${l.act.from?.trim() || '…'} → ${l.act.place?.trim() || '…'}`

function cell(l: Leg, memberId: string) {
  const r = personOnLeg(props.trip, l, memberId)
  if (r === null) return { type: 'none' as const }
  if (r === 'missing') return { type: 'missing' as const }
  if (r === 'self') return { type: 'self' as const }
  const i = rideInfo(props.trip, r)
  return { type: 'ride' as const, icon: KIND_ICON[i.kind], name: i.name, tint: rideTint(props.trip, r) }
}
const openLeg = (l: Leg) => ui.selectActivity(l.act.id)

/* ---- vehicles ---- */
const vehicles = computed(() => props.trip.vehicles || [])
const usage = (v: Vehicle) => {
  const d = vehicleDays(props.trip, v.id)
  return props.trip.days.map((_, i) => d.has(i))
}
async function dropVehicle(v: Vehicle) {
  const used = vehicleDays(props.trip, v.id).size
  if (used) {
    const ok = await confirm({ title: `Hapus ${v.name}?`, message: `${v.name} dipakai di ${used} hari. Orang di dalamnya jadi belum dapat kendaraan.`, confirmLabel: 'Hapus', danger: true })
    if (!ok) return
  }
  trips.removeVehicle(props.trip.id, v.id)
  flash(v.name + ' dihapus')
}

/* ---- a new trip from here (a Transport activity on that day) ---- */
const adding = ref(false)
const draft = reactive({ day: '0', time: '', from: '', to: '' })
const dayOptions = computed(() => props.trip.days.map((d, i) => ({ value: String(i), label: dayLabel(i) + (d.title && d.title !== 'Belum diberi nama' ? ' · ' + d.title : '') })))
function addLeg() {
  const dayIdx = Number(draft.day)
  const id = trips.addActivity(props.trip.id, dayIdx, {
    time: draft.time, dur: 60, title: draft.to.trim() ? 'Perjalanan ke ' + draft.to.trim() : 'Perjalanan', cat: 'Transport',
    place: draft.to.trim(), from: draft.from.trim() || undefined, cost: 0, note: '',
  })
  adding.value = false
  Object.assign(draft, { time: '', from: '', to: '' })
  view.value = 'perjalanan'
  nextTick(() => document.getElementById('leg-' + id)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center gap-3 flex-wrap">
      <h2 class="font-display text-[22px] md:text-[24px] font-600 mr-1">Rencana transport</h2>
      <div class="inline-flex rounded-[11px] border border-sand-line bg-white overflow-hidden text-[13px] font-700" role="tablist">
        <button role="tab" :aria-selected="view === 'orang'" class="px-[13px] py-[7px]" :class="view === 'orang' ? 'bg-ink text-white' : 'text-muted hover:text-ink'" @click="view = 'orang'">Per orang</button>
        <button role="tab" :aria-selected="view === 'perjalanan'" class="px-[13px] py-[7px]" :class="view === 'perjalanan' ? 'bg-ink text-white' : 'text-muted hover:text-ink'" @click="view = 'perjalanan'">Per perjalanan</button>
      </div>
      <div class="ml-auto flex items-center gap-4">
        <div class="text-[12px] text-muted font-600 leading-tight"><b class="block font-display text-[20px] text-ink">{{ legs.length }}</b>perjalanan</div>
        <div class="text-[12px] text-muted font-600 leading-tight"><b class="block font-display text-[20px]" :class="gaps ? 'text-warn-fg' : 'text-teal-700'">{{ gaps }}</b>belum dapat kendaraan</div>
        <CoreButton class="!py-[9px] !px-[14px] !text-[14px]" aria-label="Tambah perjalanan" @click="adding = true"><i class="i-lucide-plus" aria-hidden="true" /> <span class="hidden sm:inline">Perjalanan</span></CoreButton>
      </div>
    </div>

    <!-- empty: no Transport activities yet -->
    <div v-if="!legs.length" class="max-w-[520px] mx-auto my-6 text-center rounded-card bg-[#FFF6D9] p-[22px] shadow-card rotate-[-.6deg]">
      <i class="i-lucide-car text-[28px] text-warn-fg2" aria-hidden="true" />
      <p class="font-display text-[18px] font-600 mt-2">Belum ada perjalanan</p>
      <p class="text-[14px] text-ink-2 mt-1">Setiap kegiatan berkategori Transport di Hari muncul di sini. Atur siapa naik apa, dan lihat siapa yang belum dapat kendaraan.</p>
      <CoreButton class="mt-4 !py-[9px] !text-[14px]" @click="adding = true"><i class="i-lucide-plus" aria-hidden="true" /> Tambah perjalanan</CoreButton>
    </div>

    <!-- PER ORANG: people × trips, earliest first -->
    <template v-else-if="view === 'orang'">
      <div class="mx-wrap">
        <table class="mx">
          <thead>
            <tr>
              <th class="nm" rowspan="2">Orang</th>
              <th v-for="g in dayGroups" :key="g.dayIdx" :colspan="g.n" class="dayh d0">{{ dayLabel(g.dayIdx) }}</th>
            </tr>
            <tr>
              <th v-for="(l, i) in legs" :key="l.act.id" :class="{ d0: firstOfDay(i) }">
                <button class="text-left hover:underline" @click="openLeg(l)">
                  <span class="dd">{{ l.act.time || '–' }}</span>
                  <span class="rt">{{ route(l) }}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in people" :key="m.id">
              <td class="nm">
                <span class="flex items-center gap-2 min-w-0">
                  <CoreAvatar :name="m.name" :size="22" class="av" />
                  <span class="min-w-0"><b class="block truncate">{{ m.name }}</b><small v-if="m.note" class="note">{{ m.note }}</small></span>
                </span>
              </td>
              <td v-for="(l, i) in legs" :key="l.act.id" :class="{ d0: firstOfDay(i) }">
                <template v-for="c in [cell(l, m.id)]" :key="0">
                  <span v-if="c.type === 'none'" class="dot" aria-label="bukan perjalanannya">·</span>
                  <button v-else-if="c.type === 'missing'" class="vc bad" @click="openLeg(l)">belum ada</button>
                  <span v-else-if="c.type === 'self'" class="vc self">sendiri</span>
                  <button v-else class="vc" :style="{ background: c.tint }" @click="openLeg(l)"><i :class="c.icon" aria-hidden="true" />{{ c.name }}</button>
                </template>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td class="nm">Belum dapat</td>
              <td v-for="(l, i) in legs" :key="l.act.id" :class="{ d0: firstOfDay(i) }">
                <span v-if="legMissing(trip, l).length" class="text-warn-fg">{{ legMissing(trip, l).length }} orang</span>
                <span v-else class="text-teal-700"><i class="i-lucide-check" aria-label="semua ada" /></span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p class="text-[12px] text-muted -mt-2 md:hidden">Geser ke samping untuk perjalanan berikutnya →</p>
    </template>

    <!-- PER PERJALANAN: vehicles + every trip with its seats -->
    <div v-else class="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)] items-start">
      <aside class="flex flex-col gap-2 lg:sticky lg:top-[calc(var(--sticky-top,240px)+8px)]">
        <h3 class="font-display text-[16px] font-600">Kendaraan rombongan</h3>
        <p class="text-[12px] text-muted -mt-1">Mobil dan motor yang dipakai berulang. Kereta, pesawat dan travel cukup di perjalanannya.</p>
        <div v-for="v in vehicles" :key="v.id" class="rounded-[13px] border border-sand-line bg-white p-[9px_11px]">
          <div class="flex items-center gap-2">
            <i :class="KIND_ICON[v.kind]" class="text-[16px] text-teal-700 shrink-0" aria-hidden="true" />
            <input :value="v.name" class="flex-1 min-w-0 bg-transparent outline-none text-[14px] font-700 border-b border-transparent focus:border-teal-600" :aria-label="'Nama kendaraan ' + v.name" @change="trips.updateVehicle(trip.id, v.id, { name: ($event.target as HTMLInputElement).value.trim() || v.name })">
            <button class="w-[26px] h-[26px] rounded-full flex items-center justify-center text-muted hover:text-warn-fg hover:bg-warn-bg" :aria-label="'Hapus ' + v.name" @click="dropVehicle(v)"><i class="i-lucide-trash-2 text-[14px]" /></button>
          </div>
          <label class="flex items-center gap-1 text-[12px] text-muted mt-1">
            <input :value="v.seats" type="number" min="1" max="60" inputmode="numeric" class="money w-[44px] bg-sand-100 rounded-[6px] px-[5px] py-[1px] text-ink outline-none focus:ring-1 focus:ring-teal-600" :aria-label="'Kursi ' + v.name" @change="trips.updateVehicle(trip.id, v.id, { seats: Math.max(1, Number(($event.target as HTMLInputElement).value) || v.seats) })"> kursi
          </label>
          <div class="flex gap-[3px] mt-2" :aria-label="'Dipakai di hari'">
            <span v-for="(on, i) in usage(v)" :key="i" class="flex-1 h-[7px] rounded-[3px]" :class="on ? 'bg-teal-600' : 'bg-sand-line'" :title="dayLabel(i)" />
          </div>
        </div>
        <p v-if="!vehicles.length" class="text-[13px] text-muted rounded-field border border-dashed border-sand-line3 p-[10px]">Belum ada. Tambah lewat "+ Transport" di salah satu perjalanan.</p>
      </aside>

      <div class="flex flex-col gap-1 min-w-0">
        <template v-for="g in dayGroups" :key="g.dayIdx">
          <h3 class="text-[12px] font-800 text-muted uppercase tracking-[.05em] mt-2 mb-1">{{ dayLabel(g.dayIdx) }}</h3>
          <div
            v-for="l in legs.filter((x) => x.dayIdx === g.dayIdx)"
            :id="'leg-' + l.act.id"
            :key="l.act.id"
            class="rounded-card border bg-white p-[12px_14px] mb-2"
            :class="legMissing(trip, l).length || (!l.act.noRides && !l.act.rides?.length) ? 'border-[#F1C3A6] shadow-[inset_4px_0_0_#C85A28]' : 'border-sand-line'"
          >
            <div class="flex items-baseline gap-2 flex-wrap mb-2">
              <span class="money text-[13px] font-800 text-teal-700">{{ l.act.time || '–' }}</span>
              <button class="text-[15px] md:text-[16px] font-700 text-left hover:underline" @click="openLeg(l)">{{ route(l) }}</button>
              <span class="ml-auto text-[12px] text-muted">{{ legPeople(trip, l).length }} orang</span>
            </div>
            <TransportLegEditor :trip="trip" :leg="l" compact />
          </div>
        </template>
      </div>
    </div>

    <CoreDialog v-model:open="adding" side="center" :width="440" title="Tambah perjalanan">
      <form class="flex flex-col gap-3" @submit.prevent="addLeg">
        <label class="flex flex-col gap-[6px] min-w-0"><span class="eyebrow">Hari</span><CoreSelect v-model="draft.day" :options="dayOptions" /></label>
        <div class="flex flex-col gap-[6px] items-start"><span class="eyebrow">Jam</span><CoreTimeInput v-model="draft.time" /></div>
        <div class="grid grid-cols-[1fr_20px_1fr] gap-2 items-end">
          <label class="flex flex-col gap-[6px] min-w-0"><span class="eyebrow">Dari</span><input v-model="draft.from" class="field" placeholder="mis. Hotel"></label>
          <span class="h-[42px] flex items-center justify-center text-muted font-800">→</span>
          <label class="flex flex-col gap-[6px] min-w-0"><span class="eyebrow">Ke</span><input v-model="draft.to" class="field" placeholder="mis. Bandara"></label>
        </div>
        <p class="text-[12px] text-muted">Muncul juga sebagai kegiatan Transport di hari itu.</p>
        <div class="flex justify-end gap-2">
          <CoreButton variant="ghost" class="!py-[9px] !text-[14px]" @click="adding = false">Batal</CoreButton>
          <CoreButton type="submit" class="!py-[9px] !text-[14px]">Tambah</CoreButton>
        </div>
      </form>
    </CoreDialog>
  </div>
</template>

<style scoped>
.mx-wrap { overflow-x: auto; border: 1px solid #EDE9DA; border-radius: 14px; background: #fff; }
.mx { border-collapse: separate; border-spacing: 0; min-width: 100%; }
.mx th, .mx td { padding: 7px 8px; border-bottom: 1px solid #EDE9DA; border-left: 1px solid #F3F0E6; font-size: 12.5px; vertical-align: middle; }
.mx th { background: #FCFBF7; text-align: left; font-weight: 600; color: #33474C; min-width: 124px; vertical-align: top; }
.mx th.dayh { background: #DEEEEC; color: #0A4F55; font-weight: 800; white-space: nowrap; border-bottom-color: #C6E0DC; }
.mx th .dd { display: block; font-size: 11px; font-weight: 800; color: #5E6E71; }
.mx th .rt { display: block; font-weight: 700; color: #10262B; line-height: 1.25; margin-top: 2px; }
.mx .d0 { border-left: 2px solid #B9D8D3; }
.mx .nm { position: sticky; left: 0; z-index: 1; background: #fff; border-left: 0; width: 1%; min-width: 120px; max-width: 150px; vertical-align: middle; }
.mx th.nm { vertical-align: bottom; }
.mx th.nm { background: #FCFBF7; z-index: 2; font-weight: 700; }
.mx td.nm b { font-size: 13.5px; }
.mx .note { display: block; font-size: 11.5px; color: #5E6E71; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vc { display: inline-flex; align-items: center; gap: 5px; border-radius: 8px; padding: 4px 8px; font-weight: 700; font-size: 12px; white-space: nowrap; color: #10262B; }
.vc i { font-size: 13px; opacity: .75; }
.vc.bad { background: #FCE3D3; color: #C85A28; }
.vc.self { background: #F1EEE1; color: #5E6E71; font-weight: 600; }
.dot { display: block; text-align: center; color: #D8D0BB; }
.mx tfoot td { background: #FCFBF7; font-weight: 700; font-size: 12px; }
.mx tfoot .nm { background: #FCFBF7; }
/* phones: same table, smaller, names stay pinned while the trips swipe */
@media (max-width: 767px) {
  .mx th, .mx td { padding: 5px 6px; font-size: 11.5px; }
  .mx th { min-width: 92px; max-width: 110px; }
  .mx th.dayh { white-space: normal; max-width: none; line-height: 1.25; }
  .mx .nm { vertical-align: middle; }
  .mx th .dd { font-size: 10.5px; }
  .mx th .rt { font-size: 11.5px; }
  .mx .nm { min-width: 0; width: 96px; max-width: 96px; }
  .mx td.nm b { font-size: 12px; }
  .mx .note, .mx .av { display: none; }
  .vc { font-size: 11.5px; padding: 3px 6px; gap: 4px; white-space: normal; line-height: 1.2; text-align: left; }
  .vc i { display: none; }
}
</style>
