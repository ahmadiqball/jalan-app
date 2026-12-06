<script setup lang="ts">
import type { Trip } from '~/types/domain'
import type { Destination, Place } from '~/types/guide'
import { PLACE_TYPES, placeTypeLabel, placeTypeIcon, placeToActivity } from '~/utils/guide'
import { toMin, fromMin } from '~/utils/format'

/**
 * Rute Kelana editor: add one or more Kurasi Kelana places to a day at once.
 * Opens on the destination this route belongs to (the one that links to it,
 * else the one whose name or alias appears in the route's destination), and
 * can switch to another for a route that crosses destinations. Picks are kept
 * across destinations. Places land one hour apart from `startTime`.
 */
const props = defineProps<{ open: boolean; trip: Trip; dayIdx: number; startTime: string }>()
const emit = defineEmits<{ 'update:open': [boolean] }>()
const trips = useTripsStore()
const { flash } = useToast()
const { listDestinations, getDestination } = useGuidesAdmin()
// the destination last used per route, for this session
const lastDest = useState<Record<string, string>>('kurasi-picker-dest', () => ({}))

const dests = ref<Destination[] | null>(null)
const destId = ref('')
const placesBy = ref<Record<string, Place[]>>({})
const loadingDests = ref(false)
const loadingPlaces = ref(false)
const problem = ref('')
const q = ref('')
const kind = ref('')
const picked = ref<string[]>([])

const KINDS = [{ v: '', l: 'Semua' }, ...PLACE_TYPES.map((t) => ({ v: t.id as string, l: t.label as string }))]
const destOptions = computed(() =>
  (dests.value || []).map((d) => ({ value: d.id, label: d.published ? d.name : `${d.name} (Draf)` })),
)

function defaultDest(list: Destination[]): string {
  const remembered = lastDest.value[props.trip.id]
  if (remembered && list.some((d) => d.id === remembered)) return remembered
  const linked = list.find((d) => d.itineraryTemplateId === props.trip.id)
  if (linked) return linked.id
  const hay = `${props.trip.place} ${props.trip.name}`.toLowerCase()
  const named = list.find((d) => [d.name, ...(d.aliases || [])].some((a) => a && hay.includes(a.toLowerCase())))
  return named?.id || list[0]?.id || ''
}

async function loadPlaces(id: string) {
  if (!id || placesBy.value[id]) return
  loadingPlaces.value = true
  problem.value = ''
  try {
    const d = await getDestination(id)
    placesBy.value = { ...placesBy.value, [id]: d.places || [] }
  } catch {
    problem.value = 'Gagal memuat tempat dari Kurasi. Coba pilih destinasinya lagi.'
  } finally {
    loadingPlaces.value = false
  }
}

watch(() => props.open, async (o) => {
  if (!o) return
  q.value = ''
  kind.value = ''
  picked.value = []
  problem.value = ''
  if (!dests.value) {
    loadingDests.value = true
    try {
      dests.value = (await listDestinations()).slice().sort((a, b) => a.name.localeCompare(b.name))
    } catch {
      problem.value = 'Gagal memuat destinasi Kurasi Kelana.'
      return
    } finally {
      loadingDests.value = false
    }
  }
  destId.value = defaultDest(dests.value)
  await loadPlaces(destId.value)
})
watch(destId, (id) => {
  if (!id) return
  lastDest.value[props.trip.id] = id
  loadPlaces(id)
})

const places = computed(() => placesBy.value[destId.value] || [])
const shown = computed(() => {
  const term = q.value.trim().toLowerCase()
  return places.value.filter((p) =>
    (!kind.value || p.type === kind.value) &&
    (!term || `${p.name} ${p.area || ''} ${(p.tags || []).join(' ')}`.toLowerCase().includes(term)),
  )
})

// which days already use a place: by its Kurasi id, or by name for stops added before the link existed
const usedOn = computed(() => {
  const m = new Map<string, Set<number>>()
  props.trip.days.forEach((d, i) => d.acts.forEach((a) => {
    for (const k of [a.guidePlaceId, 'n:' + a.title.trim().toLowerCase()]) {
      if (!k) continue
      if (!m.has(k)) m.set(k, new Set())
      m.get(k)!.add(i + 1)
    }
  }))
  return m
})
function usedDays(p: Place): number[] {
  const s = new Set([...(usedOn.value.get(p.id) || []), ...(usedOn.value.get('n:' + p.name.trim().toLowerCase()) || [])])
  return [...s].sort((a, b) => a - b)
}

function add() {
  const all = new Map(Object.values(placesBy.value).flat().map((p) => [p.id, p]))
  let t = toMin(props.startTime)
  let n = 0
  for (const id of picked.value) {
    const p = all.get(id)
    if (!p) continue
    // one hour per place from the day's next free time; past midnight the time is left for the curator
    const time = t != null && t < 24 * 60 ? fromMin(t) : ''
    trips.addActivity(props.trip.id, props.dayIdx, placeToActivity(p, { time, route: true }))
    if (t != null) t += 60
    n++
  }
  flash(`${n} tempat ditambahkan ke Hari ${props.dayIdx + 1}`)
  emit('update:open', false)
}
</script>

<template>
  <CoreDialog :open="open" side="center" :width="640" :title="`Tambah dari Kurasi ke Hari ${dayIdx + 1}`" @update:open="emit('update:open', $event)">
    <div class="flex flex-col gap-3">
      <div v-if="loadingDests" class="flex flex-col gap-3" role="status" aria-label="Memuat destinasi">
        <CoreSkeleton class="h-11 w-full" />
        <SkeletonRows :count="4" />
      </div>
      <p v-else-if="!dests" class="text-[14px] text-warn-fg" role="alert">{{ problem }}</p>
      <p v-else-if="!dests.length" class="text-[14px] text-muted">
        Belum ada destinasi di Kurasi Kelana. <NuxtLink to="/admin/kurasi" class="font-600 text-teal-700">Buat dulu di Admin</NuxtLink>
      </p>
      <template v-else>
        <label class="flex flex-col gap-2">
          <span class="text-[14px] font-600 text-ink-2">Destinasi</span>
          <CoreSelect v-model="destId" :options="destOptions" />
        </label>
        <input v-model="q" type="search" class="field" placeholder="Cari nama, area, atau tag" aria-label="Cari tempat">
        <div class="flex gap-2 flex-wrap" role="group" aria-label="Jenis tempat">
          <button
            v-for="k in KINDS"
            :key="k.v"
            type="button"
            :class="kind === k.v ? 'chip-active' : 'chip-idle'"
            class="min-h-10 !px-3 !py-2"
            :aria-pressed="kind === k.v"
            @click="kind = k.v"
          >
            {{ k.l }}
          </button>
        </div>

        <p v-if="problem" class="text-[14px] text-warn-fg" role="alert">{{ problem }}</p>
        <SkeletonRows v-else-if="loadingPlaces && !places.length" :count="4" />
        <p v-else-if="!places.length" class="text-[14px] text-muted">
          Destinasi ini belum punya tempat. <NuxtLink :to="`/admin/kurasi/${destId}`" class="font-600 text-teal-700">Tambahkan di Kurasi</NuxtLink>
        </p>
        <p v-else-if="!shown.length" class="text-[14px] text-muted">Tidak ada tempat yang cocok</p>
        <ul v-else class="flex flex-col border border-sand-line rounded-card bg-white max-h-[46dvh] overflow-y-auto">
          <li v-for="p in shown" :key="p.id" class="border-b border-sand-line last:border-0">
            <label class="flex items-center gap-3 px-3 py-2 min-h-14 cursor-pointer transition-colors hover:bg-paper">
              <input v-model="picked" type="checkbox" :value="p.id" class="w-5 h-5 shrink-0 accent-teal-600">
              <span class="w-10 h-10 shrink-0 rounded-[8px] bg-paper overflow-hidden flex items-center justify-center text-ink-2" aria-hidden="true">
                <img v-if="p.gallery?.[0]" :src="p.gallery[0]" alt="" class="w-full h-full object-cover" loading="lazy">
                <i v-else :class="placeTypeIcon(p.type)" class="text-[16px]" />
              </span>
              <span class="flex-1 min-w-0">
                <span class="block text-[14px] font-600 truncate">{{ p.name }}</span>
                <span class="block text-[12px] text-muted truncate">
                  {{ placeTypeLabel(p.type) }}<span v-if="p.area"> · {{ p.area }}</span><span v-if="p.priceText"> · {{ p.priceText }}</span>
                </span>
              </span>
              <span v-if="usedDays(p).length" class="text-[12px] font-600 text-teal-700 shrink-0 text-right">Sudah di Hari {{ usedDays(p).join(', ') }}</span>
            </label>
          </li>
        </ul>
      </template>
    </div>

    <template #footer>
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <span class="text-[14px] text-muted" aria-live="polite">
          <template v-if="picked.length">{{ picked.length }} dipilih<template v-if="startTime">, mulai {{ startTime }}, 1 jam per tempat</template></template>
          <template v-else>Pilih satu atau beberapa tempat</template>
        </span>
        <div class="flex gap-3">
          <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="emit('update:open', false)">Batal</CoreButton>
          <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" :disabled="!picked.length" @click="add">Tambahkan ke Hari {{ dayIdx + 1 }}</CoreButton>
        </div>
      </div>
    </template>
  </CoreDialog>
</template>
