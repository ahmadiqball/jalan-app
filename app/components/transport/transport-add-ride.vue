<script setup lang="ts">
import type { OnceKind, Trip } from '~/types/domain'
import { ONCE_KINDS } from '~/types/domain'
import { KIND_ICON, ONCE_LABEL, shortName, type Leg } from '~/utils/transport'

/** "+ Transport": put the ticked people in a group vehicle (one already in the
 *  list, or a new car / motorbike that joins the list) or a one-off ride
 *  (train, plane, travel…) that belongs to this trip only. */
const props = defineProps<{ open: boolean; trip: Trip; leg: Leg; people: string[] }>()
const emit = defineEmits<{ 'update:open': [boolean]; added: [] }>()
const trips = useTripsStore()
const { flash } = useToast()

const model = computed({ get: () => props.open, set: (v) => emit('update:open', v) })
const names = computed(() => props.people.map((id) => shortName(props.trip.members.find((m) => m.id === id)?.name || '?')).join(', '))
const title = computed(() => (props.people.length ? `Transport untuk ${props.people.length} orang` : 'Tambah transport'))

// group vehicles not on this trip yet, with their free seats
const usedHere = computed(() => new Set((props.leg.act.rides || []).map((r) => r.vehicleId).filter(Boolean)))
const vehicles = computed(() => (props.trip.vehicles || []).filter((v) => !usedHere.value.has(v.id)))

const form = ref<null | { kind: 'mobil' | 'motor' | OnceKind; name: string; seats: number; note: string }>(null)
watch(() => props.open, (o) => { if (o) form.value = null })
function start(kind: 'mobil' | 'motor' | OnceKind) {
  form.value = { kind, name: '', seats: kind === 'mobil' ? 7 : kind === 'motor' ? 2 : 0, note: '' }
}
const isGroup = computed(() => form.value?.kind === 'mobil' || form.value?.kind === 'motor')

function done(msg: string) {
  emit('added')
  model.value = false
  flash(msg)
}
function useVehicle(id: string) {
  trips.addRide(props.trip.id, props.leg.act.id, { vehicleId: id, people: [...props.people] })
  done('Kendaraan ditambahkan')
}
function save() {
  const f = form.value
  if (!f) return
  if (f.kind === 'mobil' || f.kind === 'motor') {
    const name = f.name.trim() || (f.kind === 'mobil' ? 'Mobil' : 'Motor')
    const id = trips.addVehicle(props.trip.id, { kind: f.kind, name, seats: Math.max(1, f.seats || 1) })
    trips.addRide(props.trip.id, props.leg.act.id, { vehicleId: id, people: [...props.people] })
    done(name + ' ditambahkan')
  } else {
    trips.addRide(props.trip.id, props.leg.act.id, { kind: f.kind, name: f.name.trim() || undefined, note: f.note.trim() || undefined, people: [...props.people] })
    done(ONCE_LABEL[f.kind] + ' ditambahkan')
  }
}
</script>

<template>
  <CoreDialog v-model:open="model" side="center" :width="460" :title="title" top>
    <div class="flex flex-col gap-1">
      <p v-if="people.length" class="text-[13px] text-muted -mt-1 mb-1">{{ names }}</p>

      <template v-if="!form">
        <template v-if="vehicles.length">
          <h3 class="tr-h">Kendaraan rombongan</h3>
          <div class="rounded-field border border-sand-line bg-white overflow-hidden">
            <button
              v-for="v in vehicles"
              :key="v.id"
              class="w-full flex items-center gap-2 px-[12px] py-[10px] text-left border-t border-sand-line first:border-t-0 hover:bg-sand-100"
              @click="useVehicle(v.id)"
            >
              <i :class="KIND_ICON[v.kind]" class="text-[16px] text-teal-700" aria-hidden="true" />
              <b class="flex-1 text-[14px]">{{ v.name }}</b>
              <span class="text-[12px] text-muted">{{ v.seats }} kursi</span>
            </button>
          </div>
        </template>

        <h3 class="tr-h">Baru, dipakai lagi nanti</h3>
        <div class="flex flex-wrap gap-[6px]">
          <button class="tr-opt re" @click="start('mobil')"><i class="i-lucide-car" aria-hidden="true" /> Mobil</button>
          <button class="tr-opt re" @click="start('motor')"><i class="i-lucide-bike" aria-hidden="true" /> Motor</button>
        </div>

        <h3 class="tr-h">Sekali jalan</h3>
        <div class="flex flex-wrap gap-[6px]">
          <button v-for="k in ONCE_KINDS" :key="k" class="tr-opt" @click="start(k)"><i :class="KIND_ICON[k]" aria-hidden="true" /> {{ ONCE_LABEL[k] }}</button>
        </div>
      </template>

      <form v-else class="flex flex-col gap-3" @submit.prevent="save">
        <div class="flex items-center gap-2 text-[14px] font-700">
          <i :class="KIND_ICON[form.kind]" class="text-[18px] text-teal-700" aria-hidden="true" />
          {{ isGroup ? (form.kind === 'mobil' ? 'Mobil baru' : 'Motor baru') : ONCE_LABEL[form.kind as OnceKind] }}
          <span v-if="!isGroup" class="text-[12px] font-500 text-muted">sekali jalan, hanya di perjalanan ini</span>
        </div>
        <div :class="isGroup ? 'grid grid-cols-[1fr_96px] gap-2' : 'flex flex-col gap-3'">
          <label class="flex flex-col gap-[6px]">
            <span class="eyebrow">Nama</span>
            <input v-model="form.name" class="field" :placeholder="isGroup ? (form.kind === 'mobil' ? 'mis. Mobil sewa' : 'mis. Motor Rina') : 'mis. Travel ke bandara'" autofocus>
          </label>
          <label v-if="isGroup" class="flex flex-col gap-[6px]">
            <span class="eyebrow">Kursi</span>
            <input v-model.number="form.seats" type="number" min="1" max="60" inputmode="numeric" class="field money">
          </label>
          <label v-else class="flex flex-col gap-[6px]">
            <span class="eyebrow">Catatan</span>
            <input v-model="form.note" class="field" placeholder="mis. jam berangkat, nomor kursi, kode booking">
          </label>
        </div>
        <p v-if="isGroup" class="text-[12px] text-muted -mt-1">Masuk daftar kendaraan rombongan, jadi bisa dipilih lagi di perjalanan lain.</p>
        <div class="flex justify-end gap-2 pt-1">
          <CoreButton variant="ghost" class="!py-[9px] !text-[14px]" @click="form = null">Kembali</CoreButton>
          <CoreButton type="submit" class="!py-[9px] !text-[14px]">Tambah</CoreButton>
        </div>
      </form>
    </div>
  </CoreDialog>
</template>

<style scoped>
.tr-h { font: 800 11.5px/1.2 var(--font-sans, inherit); color: #5E6E71; text-transform: uppercase; letter-spacing: .05em; margin: 12px 0 6px; }
.tr-h:first-of-type { margin-top: 2px; }
.tr-opt { display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; font-weight: 600; border: 1px solid #E4DECB; border-radius: 10px; padding: 7px 12px; background: #fff; }
.tr-opt.re { border-color: #9CC9C3; }
.tr-opt:hover { border-color: #0E6E76; }
.tr-opt i { font-size: 15px; color: #0A4F55; }
</style>
