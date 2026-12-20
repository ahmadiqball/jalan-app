<script setup lang="ts">
import type { Activity, Trip } from '~/types/domain'
import { CATEGORIES } from '~/types/domain'
import { DUR_STEPS, durLabel, nearestDur, rp, initials } from '~/utils/format'
import { OF_SLOTS, tone, iconFor, ofText, catLabel } from '~/utils/categories'
import { outfitFind, outfitDaySet, overlapActivity } from '~/utils/derive'
import { defaultPayerId } from '#shared/utils/split'
import { comingIds, presenceOf, usesAnswers } from '#shared/utils/presence'
import { isTransport, legMissing, shortName, type Leg } from '~/utils/transport'

const props = defineProps<{ trip: Trip }>()
const ui = useUiStore()
const trips = useTripsStore()
const { flash } = useToast()
const { searchUrl } = useMaps()

const found = computed(() => {
  for (let di = 0; di < props.trip.days.length; di++) {
    const a = props.trip.days[di]!.acts.find((x) => x.id === ui.activityId)
    if (a) return { act: a, dayIdx: di, day: props.trip.days[di]! }
  }
  return null
})
const open = computed({
  get: () => !!ui.activityId && !!found.value,
  set: (v: boolean) => { if (!v) ui.selectActivity(null) },
})

function set<K extends keyof Activity>(field: K, v: Activity[K]) {
  if (found.value) trips.setActivityField(props.trip.id, found.value.act.id, field, v)
}

const durModel = computed({
  get: () => String(nearestDur(found.value?.act.dur || 0)),
  set: (v: string) => { void tryDur(parseInt(v, 10)) },
})

/* warn before committing a time/duration that collides with another activity.
 * On cancel we don't commit — the controlled inputs snap back to the old value. */
async function confirmOverlap(time: string, dur: number): Promise<boolean> {
  if (!found.value || !time) return true
  const hit = overlapActivity(found.value.day.acts, { id: found.value.act.id, time, dur })
  if (!hit) return true
  return confirm({
    title: tr('confirm.overlapTitle'),
    message: tr('confirm.overlapMsg', { title: hit.title, range: `${hit.from}–${hit.to}` }),
    confirmLabel: tr('confirm.overlapCta'),
  })
}
async function tryTime(v: string) {
  if (await confirmOverlap(v, found.value?.act.dur || 0)) set('time', v)
}
async function tryDur(v: number) {
  if (found.value && (await confirmOverlap(found.value.act.time, v))) set('dur', v)
}
const durOptions = DUR_STEPS.map((m) => ({ value: String(m), label: durLabel(m) }))
// picker = the unified budget categories; keep any legacy value (Santai/Tempat)
// selectable so old activities still show and can be re-tagged
const catOptions = computed(() => {
  const opts: { value: string; label: string }[] = CATEGORIES.map((c) => ({ value: c, label: catLabel(c) }))
  const cur = found.value?.act.cat
  if (cur && !CATEGORIES.includes(cur as (typeof CATEGORIES)[number])) {
    opts.unshift({ value: cur, label: catLabel(cur) })
  }
  return opts
})
const session = useSessionStore()
const paid = computed({
  get: () => !!found.value?.act.paid,
  set: (v: boolean) => {
    const a = found.value?.act
    // recorded here: whoever ticks it is taken as the payer (changeable in Pengeluaran)
    if (v && a && !a.payers?.length) set('payers', [{ id: defaultPayerId(props.trip, session.email), amount: a.actual ?? a.cost }])
    set('paid', v)
  },
})

/* participants (undefined = everyone; once the trip collects answers, everyone coming that day) */
const allIds = computed(() => (found.value ? comingIds(props.trip, found.value.dayIdx) : props.trip.members.map((m) => m.id)))
const selected = computed(() => found.value?.act.participants ?? allIds.value)
const forEveryone = computed(() => !found.value?.act.participants)
const awayToday = (id: string) => !!found.value && usesAnswers(props.trip) && presenceOf(props.trip, found.value.dayIdx, id) !== 'y'
function toggleParticipant(id: string) {
  const cur = [...(found.value?.act.participants ?? allIds.value)]
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
  if (!next.length) return
  const all = allIds.value
  set('participants', next.length === all.length && all.every((x) => next.includes(x)) ? undefined : next)
}

/* add a participant right here — just a name (no invite). Real invitations go
 * through the shareable link on the Anggota tab. */
const addingPerson = ref(false)
const { canAddMember } = useSubscription()
const { promptMemberLimit } = useMemberLimit()
const newName = ref('')
function addPerson() {
  const name = newName.value.trim()
  if (!name) return
  if (!canAddMember(props.trip)) return promptMemberLimit()
  const id = trips.addMember(props.trip.id, { name, email: '', role: 'Bisa ubah', status: 'aktif' })
  // only extend an explicit subset; "everyone" (undefined) already covers them
  if (found.value?.act.participants) set('participants', [...found.value.act.participants, id])
  newName.value = ''
  addingPerson.value = false
  flash(name + ' ditambahkan')
}
const splitCount = computed(() => Math.max(1, selected.value.length))
const costSub = computed(() => {
  const a = found.value?.act
  if (!a) return ''
  return a.cost ? `${splitCount.value} orang · ${rp(a.cost / splitCount.value)} per orang` : 'Aktivitas ini tidak masuk anggaran'
})

/* outfit — own act set editable, else fall back to day set */
const ownSet = computed(() => (found.value ? outfitFind(props.trip, 'act:' + found.value.act.id) : undefined))
const daySet = computed(() => (found.value ? outfitDaySet(props.trip, found.value.dayIdx) : null))
function setOutfitSlot(slot: 'top' | 'bottom' | 'shoes' | 'other', v: string) {
  if (ownSet.value) trips.setOutfitSlot(props.trip.id, ownSet.value.id, slot, v)
}
function makeOwnOutfit() {
  if (!found.value) return
  const base = daySet.value || undefined
  trips.addOutfitSet(props.trip.id, 'act:' + found.value.act.id, base ? { top: base.top, bottom: base.bottom, shoes: base.shoes, other: base.other } : undefined)
  flash(ofText(base) ? 'Disalin dari outfit hari ini, silakan ubah' : 'Set outfit aktivitas dibuat')
}
function dropOwnOutfit() {
  if (!found.value) return
  trips.removeOutfitScope(props.trip.id, 'act:' + found.value.act.id)
  flash('Aktivitas ini ikut outfit hari ini lagi')
}

const t = computed(() => (found.value ? tone(found.value.act.cat) : ['#F1EEE1', '#8A6314']))

/* Transport: where from, and who rides in what */
const leg = computed<Leg | null>(() => (found.value && isTransport(found.value.act) ? { dayIdx: found.value.dayIdx, act: found.value.act } : null))
const localePath = useLocalePath()
const legGap = computed(() => (leg.value ? legMissing(props.trip, leg.value).length : 0))

const { confirm } = useConfirm()
const { t: tr } = useI18n()
async function del() {
  if (!found.value) return
  const ok = await confirm({
    title: tr('confirm.delActTitle'),
    message: tr('confirm.delActMsg', { title: found.value.act.title || found.value.act.cat }),
    confirmLabel: tr('confirm.delActCta'),
    danger: true,
  })
  if (!ok || !found.value) return
  trips.deleteActivity(props.trip.id, found.value.act.id)
  ui.selectActivity(null)
  flash('Aktivitas dihapus')
}
</script>

<template>
  <CoreDialog v-model:open="open" :width="520" title="Detail aktivitas">
    <div v-if="found" class="flex flex-col gap-4">
      <div class="flex items-center gap-3">
        <div class="w-[42px] h-[42px] rounded-[12px] flex items-center justify-center shrink-0" :style="{ background: t[0], color: t[1] }">
          <i :class="iconFor(found.act.cat)" class="text-[20px]" />
        </div>
        <div class="text-[12px] text-muted">{{ found.day.long }}</div>
      </div>

      <label class="flex flex-col gap-[6px]">
        <span class="eyebrow">Judul</span>
        <input :value="found.act.title" placeholder="Judul aktivitas" class="field !text-[16px] !font-600" @input="set('title', ($event.target as HTMLInputElement).value)">
      </label>

      <div class="grid grid-cols-2 gap-3">
        <div class="flex flex-col gap-[6px]">
          <span class="eyebrow">Jam</span>
          <CoreTimeInput :model-value="found.act.time" @update:model-value="tryTime" />
        </div>
        <label class="flex flex-col gap-[6px]">
          <span class="eyebrow">Durasi</span>
          <CoreSelect v-model="durModel" :options="durOptions" />
        </label>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <label class="flex flex-col gap-[6px]">
          <span class="eyebrow">Kategori</span>
          <CoreSelect :model-value="found.act.cat" :options="catOptions" @update:model-value="set('cat', $event)" />
        </label>
        <label class="flex flex-col gap-[6px]">
          <span class="eyebrow">Biaya</span>
          <CoreMoneyInput :model-value="found.act.cost" @update:model-value="set('cost', $event)" />
        </label>
      </div>
      <div class="text-[12px] text-muted -mt-2">{{ costSub }}</div>

      <label v-if="found.act.cost > 0" class="flex items-center justify-between gap-3 bg-paper rounded-field px-[13px] py-[11px] cursor-pointer">
        <div>
          <div class="text-[14px] font-600">Sudah dibayar</div>
          <div class="text-[12px] text-muted">{{ paid ? 'Dihitung sebagai pengeluaran' : 'Masih rencana — belum masuk terpakai' }}</div>
        </div>
        <CoreCheckbox :model-value="paid" @update:model-value="paid = $event" />
      </label>

      <label v-if="leg" class="flex flex-col gap-[6px]">
        <span class="eyebrow">Dari</span>
        <input :value="found.act.from || ''" placeholder="mis. Hotel" class="field" @input="set('from', ($event.target as HTMLInputElement).value || undefined)">
      </label>
      <div class="flex flex-col gap-[6px]">
        <div class="flex items-center justify-between">
          <span class="eyebrow">{{ leg ? 'Ke' : 'Tempat' }}</span>
          <a
            v-if="found.act.place?.trim()"
            :href="searchUrl({ name: found.act.place, placeId: found.act.placeId }, trip.place)"
            target="_blank"
            rel="noopener"
            class="text-[12px] font-600 text-teal-600 hover:text-teal-700 flex items-center gap-1"
          >
            <i class="i-lucide-map-pin text-[14px]" /> Buka di Maps
          </a>
        </div>
        <CorePlaceInput
          :model-value="found.act.place"
          :place-id="found.act.placeId"
          @update:model-value="set('place', $event)"
          @update:place-id="set('placeId', $event)"
        />
      </div>

      <!-- participants -->
      <div>
        <div class="flex items-baseline gap-2 flex-wrap">
          <span class="eyebrow">Peserta</span>
          <span v-if="forEveryone" class="text-[12px] text-muted">{{ usesAnswers(trip) ? 'Semua yang ikut hari ini' : 'Semua' }} · {{ selected.length }} orang</span>
          <span v-else class="text-[12px] text-muted">Hanya yang dipilih · {{ selected.length }} orang</span>
        </div>
        <div class="flex flex-wrap gap-2 mt-2">
          <button
            v-for="m in trip.members"
            :key="m.id"
            class="flex items-center gap-2 rounded-pill pl-[6px] pr-[12px] py-[5px] border transition-colors"
            :class="selected.includes(m.id) ? 'border-teal-600 bg-teal-100 text-teal-700' : awayToday(m.id) ? 'border-dashed border-sand-line3 text-muted hover:border-teal-600' : 'border-sand-line text-muted hover:border-teal-600'"
            :title="awayToday(m.id) && !selected.includes(m.id) ? 'Tidak ikut hari ini' : undefined"
            @click="toggleParticipant(m.id)"
          >
            <span class="w-[22px] h-[22px] rounded-full bg-white/70 flex items-center justify-center text-[12px] font-700">{{ initials(m.name) }}</span>
            <span class="text-[12px] font-600" :class="awayToday(m.id) && !selected.includes(m.id) ? 'line-through' : ''">{{ shortName(m.name) }}</span>
          </button>
          <button
            v-if="!addingPerson"
            class="flex items-center gap-1 rounded-pill px-[12px] py-[6px] border border-dashed border-sand-line3 text-muted text-[12px] font-600 hover:border-teal-600 hover:text-teal-700 transition-colors"
            @click="addingPerson = true"
          >
            <i class="i-lucide-user-plus text-[14px]" /> Tambah nama
          </button>
        </div>

        <div v-if="addingPerson" class="mt-3 flex items-center gap-2">
          <input v-model="newName" placeholder="Nama peserta" class="field !py-[9px] flex-1" @keydown.enter="addPerson">
          <CoreButton variant="teal" class="!px-[14px] !py-[9px] !text-[12px]" @click="addPerson">Tambah</CoreButton>
          <button class="text-[12px] font-600 text-muted px-1 hover:text-ink" @click="addingPerson = false">Batal</button>
        </div>
        <div v-if="addingPerson" class="text-[12px] text-muted mt-2">Cukup nama buat bagi biaya. Undang lewat link di tab Anggota.</div>
      </div>

      <div v-if="leg" class="flex flex-col gap-2 border-t border-sand-line pt-4">
        <div class="flex items-center gap-2">
          <span class="eyebrow flex-1">Kendaraan</span>
          <span v-if="legGap" class="text-[12px] font-700 text-warn-fg">{{ legGap }} belum dapat</span>
          <NuxtLink :to="localePath(`/trip/${trip.id}/transport`)" class="text-[12px] font-700 text-teal-700 hover:underline" @click="ui.selectActivity(null)">Rencana transport →</NuxtLink>
        </div>
        <TransportLegEditor :trip="trip" :leg="leg" />
      </div>

      <label class="flex flex-col gap-[6px]">
        <span class="eyebrow">Catatan</span>
        <textarea :value="found.act.note" rows="3" placeholder="Tambah catatan…" class="field resize-none" @input="set('note', ($event.target as HTMLTextAreaElement).value)" />
      </label>

      <!-- Rute Kelana: curator's reason + tip. Editable on a route (admin), read-only on a trip made from one -->
      <div v-if="trip.status === 'template'" class="bg-teal-100/60 rounded-card p-[14px_16px] flex flex-col gap-3">
        <div class="text-[12px] text-teal-700 font-600 flex items-center gap-[6px]"><i class="i-lucide-book-open text-[14px]" aria-hidden="true" /> Tampil di halaman cerita rute</div>
        <p v-if="found.act.guidePlaceId" class="text-[12px] text-ink-2 flex items-start gap-[6px]">
          <i class="i-lucide-library text-[14px] mt-[1px] shrink-0" aria-hidden="true" />
          <span>Diambil dari Kurasi Kelana. Perubahan di sini hanya untuk rute ini, Kurasi tidak ikut berubah.</span>
        </p>
        <AdminImageField :model-value="found.act.photo || ''" label="Foto tempat (opsional)" box-class="h-[150px]" @update:model-value="set('photo', $event)" />
        <div v-if="found.act.photo" class="grid gap-2 sm:grid-cols-2 -mt-1">
          <input
            :value="found.act.photoCredit || ''"
            class="field !py-[8px] !text-[12px] bg-white"
            :class="!found.act.photoCredit?.trim() && '!border-warn-fg'"
            placeholder="Kredit foto, mis. Nama, CC BY-SA 4.0"
            aria-label="Kredit foto"
            :aria-invalid="!found.act.photoCredit?.trim() || undefined"
            aria-describedby="act-credit-hint"
            @input="set('photoCredit', ($event.target as HTMLInputElement).value)"
          >
          <input :value="found.act.photoSource || ''" class="field !py-[8px] !text-[12px] bg-white money" placeholder="Link sumber foto (opsional)" aria-label="Link sumber foto" @input="set('photoSource', ($event.target as HTMLInputElement).value)">
          <p v-if="!found.act.photoCredit?.trim()" id="act-credit-hint" class="sm:col-span-2 text-[12px] font-600 text-warn-fg flex items-start gap-1">
            <i class="i-lucide-image-off text-[14px] mt-[1px] shrink-0" aria-hidden="true" />
            <span>Kredit foto belum diisi. Tanpa kredit, foto tetap tampil di halaman rute tapi tanpa atribusi.</span>
          </p>
        </div>
        <label class="flex flex-col gap-[6px]">
          <span class="eyebrow">Ada apa di sana</span>
          <textarea :value="found.act.what || ''" rows="3" placeholder="mis. Pantai pasir merah muda, airnya jernih sampai karang di bawahnya kelihatan." class="field resize-none bg-white" @input="set('what', ($event.target as HTMLTextAreaElement).value)" />
        </label>
        <label class="flex flex-col gap-[6px]">
          <span class="eyebrow">Kenapa ke sini</span>
          <textarea :value="found.act.why || ''" rows="3" placeholder="mis. Sunrise di sini paling sepi sebelum jam 6, sebelum rombongan tur datang." class="field resize-none bg-white" @input="set('why', ($event.target as HTMLTextAreaElement).value)" />
        </label>
        <label class="flex flex-col gap-[6px]">
          <span class="eyebrow">Tips</span>
          <textarea :value="found.act.tip || ''" rows="2" placeholder="mis. Bawa jaket, suhunya bisa 8°C." class="field resize-none bg-white" @input="set('tip', ($event.target as HTMLTextAreaElement).value)" />
        </label>
      </div>
      <div v-else-if="found.act.what || found.act.why || found.act.tip || found.act.photo" class="bg-teal-100/60 rounded-card p-[14px_16px] flex flex-col gap-2">
        <div class="text-[12px] text-teal-700 font-600 flex items-center gap-[6px]"><i class="i-lucide-route text-[14px]" aria-hidden="true" /> Dari Rute Kelana</div>
        <img v-if="found.act.photo" :src="found.act.photo" :alt="found.act.place || found.act.title" class="w-full h-[140px] object-cover rounded-[12px]">
        <p v-if="found.act.what" class="text-[14px] text-ink-2 leading-[1.55]">{{ found.act.what }}</p>
        <p v-if="found.act.why" class="text-[14px] text-ink-2 leading-[1.55]">{{ found.act.why }}</p>
        <p v-if="found.act.tip" class="text-[14px] text-ink-2 flex gap-2"><i class="i-lucide-lightbulb text-[16px] text-warn-fg2 shrink-0 mt-[2px]" aria-hidden="true" /><span>{{ found.act.tip }}</span></p>
      </div>

      <!-- outfit (editable) -->
      <div class="bg-paper rounded-card p-[14px_16px]">
        <div class="flex items-center justify-between mb-2">
          <span class="eyebrow">Outfit</span>
          <span class="rounded-pill px-[9px] py-[3px] text-[12px] font-700" :class="ownSet ? 'bg-sand-100 text-warn-fg2' : 'bg-teal-100 text-teal-700'">
            {{ ownSet ? 'Khusus aktivitas' : (ofText(daySet) ? 'Ikut outfit hari ini' : 'Belum diisi') }}
          </span>
        </div>

        <template v-if="ownSet">
          <div class="flex flex-col gap-2">
            <label v-for="[k, label, ph, icon] in OF_SLOTS" :key="k" class="flex items-center gap-2 bg-white rounded-field px-[12px] py-[8px]">
              <i :class="icon" class="text-[16px] text-teal-700 shrink-0" />
              <input :value="ownSet[k]" :placeholder="label + ', mis. ' + ph" class="flex-1 bg-transparent outline-none text-[14px] min-w-0" @input="setOutfitSlot(k, ($event.target as HTMLInputElement).value)">
            </label>
          </div>
          <button class="text-[12px] font-600 text-muted mt-2 hover:text-warn-fg" @click="dropOwnOutfit">Ikut outfit hari ini lagi</button>
        </template>
        <template v-else>
          <div v-if="ofText(daySet)" class="text-[14px] text-ink-2">{{ ofText(daySet) }}</div>
          <div v-else class="text-[14px] text-muted">Outfit hari ini belum diisi.</div>
          <button class="text-[12px] font-600 text-teal-600 mt-2" @click="makeOwnOutfit">+ Outfit khusus aktivitas</button>
        </template>
      </div>
    </div>

    <template #footer>
      <button class="text-warn-fg text-[14px] font-600 flex items-center gap-2 hover:underline" @click="del">
        <i class="i-lucide-trash-2 text-[16px]" /> Hapus aktivitas
      </button>
    </template>
  </CoreDialog>
</template>
