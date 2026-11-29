<script setup lang="ts">
import type { PackItem, Trip } from '~/types/domain'
import type { PackRecItem } from '~/types/content'
import { matKey } from '~/utils/motifs'
import { defaultPayerId } from '#shared/utils/split'
import { goUrl, needsBuy, recFits, recGroup, starterFor } from '~/utils/packing'

/**
 * Barang: a per-person packing checklist.
 *  - Each member ticks their own personal items; shared items (P3K, speaker)
 *    exist once and one member brings them (group trips only).
 *  - An empty list starts from the Kelana catalog's "daftar awal" for this
 *    kind of trip, in one tap.
 *  - "Perlu beli" collects what's still to buy, with Kelana's recommended
 *    product link (affiliate, disclosed) — the one place links show up.
 */
const props = defineProps<{ trip: Trip }>()
const trips = useTripsStore()
const session = useSessionStore()
const { flash } = useToast()
const { packing } = useDerived(() => props.trip)
const { recs: catalog } = useContent()
const { t } = useI18n()

const me = computed(() => defaultPayerId(props.trip, session.email))
const isGroup = computed(() => props.trip.members.length > 1)
const tripKind = computed(() => t('cat.' + matKey(props.trip.mat)).toLowerCase())
const recById = computed(() => Object.fromEntries(catalog.value.map((r) => [r.id, r])))

/* ---- the list ---- */
const items = computed(() => props.trip.packing.flatMap((g) => g.items))
// group trips: shared items get their own section; solo: everything in its group
const sharedItems = computed(() => (isGroup.value ? items.value.filter((i) => i.shared) : []))
const groups = computed(() =>
  props.trip.packing
    .map((g) => ({ name: g.name, items: g.items.filter((i) => !(isGroup.value && i.shared)) }))
    .filter((g) => g.items.length),
)
const toggle = (i: PackItem) => trips.togglePackItem(props.trip.id, i.id, me.value)
function buy(i: PackItem) {
  const was = needsBuy(i, me.value)
  trips.toggleBuyItem(props.trip.id, i.id, me.value)
  flash(was ? `${i.label}: tidak perlu beli` : `${i.label} masuk daftar perlu beli`)
}
const bringer = (i: PackItem, id: string | undefined) => trips.setPackBringer(props.trip.id, i.id, id)
function remove(i: PackItem) {
  trips.removePackItem(props.trip.id, i.id)
  flash(`${i.label} dihapus`)
}

/* ---- perlu beli: the shopping moment ---- */
const toBuy = computed(() => items.value.filter((i) => needsBuy(i, me.value)))
// catalog items link through /go/ (current link, counted); older items keep their own url
function buyLink(i: PackItem): { href: string; affiliate: boolean; product?: string } | null {
  const rec = i.recId ? recById.value[i.recId] : undefined
  if (rec?.url) return { href: goUrl(rec.id), affiliate: true, product: rec.product }
  if (i.url) return { href: i.url, affiliate: false }
  return null
}
const anyAffiliate = computed(() => toBuy.value.some((i) => buyLink(i)?.affiliate))

/* ---- starting from the Kelana list ---- */
const starter = computed(() => starterFor(catalog.value, props.trip))
function useStarter() {
  trips.addPackFromRecs(props.trip.id, starter.value)
  flash(`${starter.value.length} barang dari daftar Kelana ditambahkan`)
}

/* ---- more from Kelana: catalog items that fit and aren't on the list ---- */
const onList = computed(() => new Set(items.value.map((i) => i.label.trim().toLowerCase())))
const suggestions = computed(() =>
  catalog.value
    .filter((r) => r.label.trim() && !onList.value.has(r.label.trim().toLowerCase()) && recFits(r, props.trip))
    // the starter ones first: they're the ones Kelana thinks matter most
    .sort((a, b) => Number(!!b.starter) - Number(!!a.starter))
    .slice(0, 12),
)
function addRec(r: PackRecItem) {
  trips.addPackFromRecs(props.trip.id, [r])
  flash(r.label + ' ditambahkan')
}

/* ---- add your own ---- */
const addOpen = ref(false)
const newItem = ref('')
const newGroup = ref('Pakaian')
const newReq = ref(false)
const newShared = ref(false)
const groupOptions = computed(() => {
  const names = props.trip.packing.map((g) => g.name)
  for (const d of ['Dokumen', 'Pakaian', 'Elektronik', 'Perlengkapan', 'Lain-lain']) if (!names.includes(d)) names.push(d)
  return names
})
function add() {
  if (!newItem.value.trim()) return
  trips.addPackItem(props.trip.id, newGroup.value, {
    label: newItem.value.trim(), req: newReq.value, done: false, ...(isGroup.value && newShared.value ? { shared: true } : {}),
  })
  newItem.value = ''
  newReq.value = false
  newShared.value = false
  addOpen.value = false
  flash('Barang ditambahkan')
}
</script>

<template>
  <div class="flex flex-col gap-5 max-w-[760px]">
    <!-- summary: my packing, then the group's shared items -->
    <section v-if="packing.total" class="bg-sand-100 rounded-card p-4 flex flex-wrap items-center gap-x-4 gap-y-3" aria-label="Ringkasan barang">
      <div class="w-[42px] h-[42px] rounded-full bg-white flex items-center justify-center text-teal-700 shrink-0" aria-hidden="true">
        <i class="i-lucide-luggage text-[20px]" />
      </div>
      <div class="flex-1 min-w-[180px]">
        <div class="text-[14px] font-700">{{ isGroup ? 'Barangmu' : 'Barang' }}: {{ packing.done }} dari {{ packing.total }} sudah dikemas</div>
        <div class="text-[13px] mt-1" :class="packing.reqLeft > 0 ? 'text-warn-fg font-600' : 'text-ink-2'">
          {{ packing.reqLeft > 0 ? packing.reqLeft + ' barang wajib belum dikemas' : 'Semua barang wajib sudah dikemas' }}
        </div>
        <div v-if="isGroup && packing.shared" class="text-[13px] text-ink-2 mt-1">
          Barang bersama: {{ packing.sharedAssigned }} dari {{ packing.shared }} sudah ada yang bawa
        </div>
      </div>
      <div class="w-full sm:w-[160px]"><CoreBar :pct="packing.total ? (packing.done / packing.total) * 100 : 0" :color="'#2F6B54'" /></div>
    </section>

    <!-- perlu beli: what's still to buy, with Kelana's pick -->
    <section v-if="toBuy.length" class="card p-4 md:p-5" aria-labelledby="buy-h">
      <div class="flex items-center gap-2">
        <i class="i-lucide-shopping-bag text-[18px] text-ink-2" aria-hidden="true" />
        <h3 id="buy-h" class="font-display text-[16px] font-600">Perlu dibeli ({{ toBuy.length }})</h3>
      </div>
      <ul class="mt-2">
        <!-- narrow phones: the name keeps the full width, the buttons drop below it -->
        <li v-for="i in toBuy" :key="i.id" class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 border-b border-sand-line last:border-0">
          <div class="flex-1 min-w-[170px]">
            <div class="text-[14px] font-600 break-words">{{ i.label }}</div>
            <div v-if="buyLink(i)?.product" class="text-[12px] text-muted mt-1 break-words">Pilihan Kelana: {{ buyLink(i)!.product }}</div>
          </div>
          <a
            v-if="buyLink(i)"
            :href="buyLink(i)!.href"
            target="_blank"
            :rel="buyLink(i)!.affiliate ? 'sponsored nofollow noopener' : 'noopener'"
            class="min-h-11 inline-flex items-center gap-1 rounded-pill bg-teal-100 text-teal-700 px-4 text-[13px] font-600 shrink-0 transition-colors hover:bg-teal-deep"
            :aria-label="`Lihat rekomendasi untuk ${i.label} (tab baru)`"
          >
            Lihat <i class="i-lucide-arrow-up-right text-[14px]" aria-hidden="true" />
          </a>
          <button
            type="button"
            class="min-h-11 px-3 rounded-pill text-[13px] font-600 text-ink-2 shrink-0 transition-colors hover:bg-sand-100"
            :aria-label="`${i.label} sudah dibeli`"
            @click="buy(i)"
          >
            Sudah
          </button>
        </li>
      </ul>
      <!-- honest about the money: shown whenever an affiliate link is on screen -->
      <p v-if="anyAffiliate" class="flex items-start gap-2 text-[12px] text-muted leading-[1.5] mt-3">
        <i class="i-lucide-info text-[14px] shrink-0 mt-[1px]" aria-hidden="true" />
        Link "Lihat" adalah link afiliasi. Kalau kamu beli lewat link ini, Kelana dapat komisi kecil tanpa biaya tambahan untukmu.
      </p>
    </section>

    <!-- header -->
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-display text-[24px] font-600">Barang</h2>
      <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="addOpen = true">
        <i class="i-lucide-plus" aria-hidden="true" /> Tambah barang
      </CoreButton>
    </div>

    <!-- empty: start from Kelana's list for this kind of trip -->
    <section v-if="!items.length && starter.length" class="card p-5" aria-labelledby="starter-h">
      <div class="flex items-start gap-3">
        <span class="w-10 h-10 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center shrink-0" aria-hidden="true"><i class="i-lucide-list-checks text-[20px]" /></span>
        <div class="min-w-0">
          <h3 id="starter-h" class="text-[16px] font-700 leading-snug">Mulai dari daftar Kelana</h3>
          <p class="text-[13px] text-ink-2 leading-[1.5] mt-1">{{ starter.length }} barang untuk trip {{ tripKind }}, disusun tim Kelana. Bisa diubah kapan saja.</p>
        </div>
      </div>
      <ul class="flex flex-wrap gap-2 mt-3" aria-label="Isi daftar">
        <li v-for="r in starter.slice(0, 8)" :key="r.id" class="rounded-pill bg-sand-100 px-3 py-1 text-[13px] text-ink-2">{{ r.label }}</li>
        <li v-if="starter.length > 8" class="rounded-pill px-2 py-1 text-[13px] text-muted">+{{ starter.length - 8 }} lainnya</li>
      </ul>
      <div class="flex flex-wrap gap-2 mt-4">
        <CoreButton variant="primary" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="useStarter">Pakai daftar ini</CoreButton>
        <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="addOpen = true">Isi sendiri</CoreButton>
      </div>
    </section>
    <button
      v-else-if="!items.length"
      type="button"
      class="border border-dashed border-sand-line3 rounded-card min-h-[180px] flex flex-col items-center justify-center gap-2 text-muted transition-colors hover:border-teal-600 hover:text-teal-700"
      @click="addOpen = true"
    >
      <i class="i-lucide-luggage text-[26px]" aria-hidden="true" />
      <span class="text-[14px] font-600">Belum ada barang</span>
    </button>

    <!-- shared: once per trip, one person brings it -->
    <section v-if="sharedItems.length" class="card p-2" aria-labelledby="shared-h">
      <div class="px-3 pt-2 pb-1">
        <h3 id="shared-h" class="text-[14px] font-700">Barang bersama</h3>
        <p class="text-[12px] text-muted mt-1">Cukup satu orang yang bawa. Atur siapa lewat ⋯</p>
      </div>
      <ul>
        <PackingItem
          v-for="i in sharedItems" :key="i.id" :item="i" :me="me" :members="trip.members" :is-group="isGroup"
          @toggle="toggle(i)" @buy="buy(i)" @bringer="bringer(i, $event)" @remove="remove(i)"
        />
      </ul>
    </section>

    <!-- personal: each person ticks their own -->
    <section v-if="groups.length" class="card p-2" :aria-label="isGroup ? 'Barang pribadi' : 'Daftar barang'">
      <p v-if="isGroup" class="px-3 pt-2 text-[12px] text-muted">Barang pribadi: centangmu hanya untukmu, teman mencentang punya mereka sendiri.</p>
      <div v-for="g in groups" :key="g.name" class="py-1 border-b border-sand-100 last:border-0">
        <h3 class="text-[13px] font-700 text-ink-2 px-3 pt-2 pb-1">{{ g.name }}</h3>
        <ul>
          <PackingItem
            v-for="i in g.items" :key="i.id" :item="i" :me="me" :members="trip.members" :is-group="isGroup"
            @toggle="toggle(i)" @buy="buy(i)" @bringer="bringer(i, $event)" @remove="remove(i)"
          />
        </ul>
      </div>
    </section>

    <!-- more from Kelana -->
    <section v-if="items.length && suggestions.length" class="card p-4 md:p-5" aria-labelledby="sugg-h">
      <div class="flex items-center gap-2">
        <i class="i-lucide-list-plus text-teal-700 text-[16px]" aria-hidden="true" />
        <h3 id="sugg-h" class="font-display text-[16px] font-600">Tambahan dari Kelana</h3>
      </div>
      <p class="text-[13px] text-muted mt-1">Cocok untuk trip {{ tripKind }}. Ketuk untuk menambah.</p>
      <div class="flex flex-wrap gap-2 mt-3">
        <button
          v-for="r in suggestions"
          :key="r.id"
          type="button"
          class="min-h-10 flex items-center gap-2 rounded-pill border border-sand-line2 px-3 py-2 text-[13px] text-ink-2 transition-colors hover:border-teal-600 hover:text-teal-700"
          :aria-label="`Tambah ${r.label}`"
          @click="addRec(r)"
        >
          <i class="i-lucide-plus text-[14px] text-teal-700" aria-hidden="true" />
          {{ r.label }}
          <span v-if="r.req" class="text-[11px] font-700 text-warn-fg">wajib</span>
          <span v-if="r.shared && isGroup" class="text-[11px] font-600 text-muted">bersama</span>
          <span class="sr-only">, grup {{ recGroup(r) }}</span>
        </button>
      </div>
    </section>

    <!-- add item popup -->
    <CoreDialog v-model:open="addOpen" side="center" :width="420" title="Tambah barang">
      <div class="flex flex-col gap-3">
        <CoreInput v-model="newItem" label="Barang baru" placeholder="mis. Sunblock" @keydown.enter="add" />
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">Grup</span><CoreSelect v-model="newGroup" :options="groupOptions" /></label>
        <label class="flex items-center gap-3 min-h-11 text-[14px] text-ink-2 cursor-pointer">
          <CoreCheckbox :model-value="newReq" @update:model-value="newReq = $event" /> Barang wajib
        </label>
        <label v-if="isGroup" class="flex items-start gap-3 min-h-11 text-[14px] text-ink-2 cursor-pointer">
          <CoreCheckbox class="mt-[2px]" :model-value="newShared" @update:model-value="newShared = $event" />
          <span>Barang bersama<span class="block text-[12px] text-muted mt-1">Cukup satu orang yang bawa, mis. P3K atau speaker.</span></span>
        </label>
      </div>
      <template #footer>
        <div class="flex justify-end gap-3">
          <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="addOpen = false">Batal</CoreButton>
          <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" @click="add">Tambah</CoreButton>
        </div>
      </template>
    </CoreDialog>
  </div>
</template>
