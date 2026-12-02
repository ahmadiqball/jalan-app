<script setup lang="ts">
import type { Destination, DestinationEn, Place, PlaceEn } from '~/types/guide'
import { autoEnPlace, destUnits, placeUnits, setGuideEn, type GuideUnit } from '~/utils/guide-i18n'
import type { MapUnit } from '~/utils/translate-file'

/**
 * "English" tab of the destination editor: the destination and every place
 * as a map, Indonesian beside English (components/admin/admin-english-map).
 * English from the AI round trip or a hand edit stays here until "Simpan
 * English", which saves only what changed. The Indonesian is edited in the
 * Konten tab.
 */
const props = defineProps<{ dest: Destination; places: Place[] }>()
const emit = defineEmits<{ savedDest: [Destination]; savedPlaces: [Place[]] }>()
const { saveDestination, savePlace } = useGuidesAdmin()
const { flash } = useToast()

// working copies of the English, so typing doesn't touch the Konten forms
const destEn = ref<DestinationEn>(structuredClone(toRaw(props.dest.en || {})))
const placeEn = ref<Record<string, PlaceEn>>({})
const dirty = ref(new Set<string>())
function syncFrom(places: Place[]) {
  for (const p of places) if (!dirty.value.has(p.id)) placeEn.value[p.id] = structuredClone(toRaw(p.en || {}))
}
syncFrom(props.places)
watch(() => props.places, syncFrom)
watch(() => props.dest.en, (en) => { if (!dirty.value.has('dest')) destEn.value = structuredClone(toRaw(en || {})) })

const units = computed<GuideUnit[]>(() => [
  ...destUnits({ ...props.dest, en: destEn.value }),
  ...props.places.flatMap((p) => placeUnits({ ...p, en: placeEn.value[p.id] })),
])


function setText(u: GuideUnit, text: string, src = u.src) {
  dirty.value.add(u.owner)
  if (u.owner === 'dest') destEn.value = setGuideEn({ ...destEn.value }, u.field, text, src)
  else placeEn.value[u.owner] = setGuideEn({ ...(placeEn.value[u.owner] || {}) }, u.field, text, src)
}

const saving = ref(false)
async function save() {
  if (!dirty.value.size || saving.value) return
  saving.value = true
  const failed: string[] = []
  const savedPlaces: Place[] = []
  try {
    for (const owner of [...dirty.value]) {
      try {
        if (owner === 'dest') {
          emit('savedDest', await saveDestination({ ...props.dest, en: destEn.value }))
        } else {
          const p = props.places.find((x) => x.id === owner)
          if (p) savedPlaces.push(await savePlace({ ...p, en: placeEn.value[owner] }))
        }
        dirty.value.delete(owner)
      } catch (e) {
        const x = e as { data?: { statusMessage?: string } }
        failed.push(x?.data?.statusMessage || owner)
      }
    }
    if (savedPlaces.length) emit('savedPlaces', savedPlaces)
    flash(failed.length ? `Sebagian gagal disimpan: ${failed[0]}` : 'English disimpan')
  } finally {
    saving.value = false
  }
}
// price, hours, tags and badge get their English automatically: shown, not edited
const AUTO_LABELS = { priceText: 'Perkiraan harga', openHours: 'Jam buka', tags: 'Tag', badge: 'Badge' } as const
function autoRows(owner: string) {
  const p = props.places.find((x) => x.id === owner)
  if (!p) return []
  const en = autoEnPlace(p)
  return (Object.keys(AUTO_LABELS) as (keyof typeof AUTO_LABELS)[]).flatMap((f) => {
    const id = Array.isArray(p[f]) ? (p[f] as string[]).join(', ') : String(p[f] ?? '').trim()
    if (!id) return []
    const out = Array.isArray(en[f]) ? (en[f] as string[]).join(', ') : String(en[f] ?? '')
    return [{ field: f, label: AUTO_LABELS[f], id, en: out, same: out === id }]
  })
}
// map plumbing: one group per owner (dest or place), auto rows per place
const byKey = computed(() => new Map(units.value.map((u) => [u.key, u])))
const groupOf = (u: MapUnit) => (u as GuideUnit).owner
const auto = computed(() => Object.fromEntries(props.places.map((p) => [p.id, autoRows(p.id)])))
const target = computed(() => ({ type: 'kurasi' as const, ref: props.dest.id, name: props.dest.name }))
function setOne(key: string, text: string, src: string) {
  const u = byKey.value.get(key)
  if (u) setText(u, text, src)
}
function applyAll(entries: { key: string; text: string; src: string }[]) {
  for (const e of entries) setOne(e.key, e.text, e.src)
}
const previewHref = computed(() => `/en/kurasi/${props.dest.slug}`)

defineExpose({ dirtyCount: computed(() => dirty.value.size) })
</script>

<template>
  <div class="flex flex-col gap-4">
    <AdminEnglishMap :units="units" :target="target" :group-of="groupOf" :auto="auto" :preview-href="previewHref" @set="setOne" @apply="applyAll" />

    <!-- one save for everything typed or uploaded here; stays in reach while scrolling -->
    <div v-if="dirty.size" class="sticky bottom-[calc(12px+var(--safe-b))] z-10 self-end card shadow-lift p-2 pl-4 flex items-center gap-3">
      <span class="text-[14px] font-600 text-ink-2">{{ dirty.size }} bagian berubah</span>
      <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" :disabled="saving" @click="save">{{ saving ? 'Menyimpan…' : 'Simpan English' }}</CoreButton>
    </div>
  </div>
</template>
