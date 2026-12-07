<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { answerDays, type Answer } from '#shared/utils/presence'
import { shortName } from '~/utils/transport'

/** "Kamu ikut?": Ikut / Mungkin / Tidak, the days (days in the middle can be
 *  skipped), a note, and what it does to the days' activities before saving.
 *  Popup on desktop, bottom sheet on phones. Also answers for another member
 *  when the owner or an editor opens it for them. */
const props = defineProps<{ open: boolean; trip: Trip; memberId: string; later?: boolean }>()
const emit = defineEmits<{ 'update:open': [boolean]; saved: []; later: [] }>()
const { me, preview, save } = usePresence(() => props.trip)

const model = computed({ get: () => props.open, set: (v) => emit('update:open', v) })
const member = computed(() => props.trip.members.find((m) => m.id === props.memberId))
const self = computed(() => me.value?.id === props.memberId)
const title = computed(() => (self.value ? 'Kamu ikut?' : `${shortName(member.value?.name || '')} ikut?`))

const answer = ref<Answer>('y')
const days = ref<number[]>([])
const note = ref('')
const all = computed(() => props.trip.days.map((_, i) => i))
watch(
  () => [props.open, props.memberId] as const,
  ([o]) => {
    if (!o) return
    const m = member.value
    answer.value = m?.rsvp || 'y'
    const had = m?.rsvp ? answerDays(props.trip, props.memberId) : []
    days.value = had.length ? had : [...all.value]
    note.value = m?.note || ''
  },
  { immediate: true },
)

const OPTS: { v: Answer; label: string; icon: string }[] = [
  { v: 'y', label: 'Ikut', icon: 'i-lucide-check' },
  { v: 'm', label: 'Mungkin', icon: 'i-lucide-circle-help' },
  { v: 'n', label: 'Tidak', icon: 'i-lucide-x' },
]
const withDays = computed(() => answer.value !== 'n')
function toggleDay(i: number) {
  days.value = days.value.includes(i) ? days.value.filter((x) => x !== i) : [...days.value, i].sort((a, b) => a - b)
}
const allOn = computed(() => days.value.length === all.value.length)

/* what this answer does to the days, shown before saving */
const impact = computed(() => {
  const who = self.value ? 'Kamu' : shortName(member.value?.name || '')
  const yourActs = self.value ? 'Kegiatanmu' : 'Kegiatannya'
  if (answer.value === 'n') return `${who} tidak dihitung di semua hari, termasuk biaya dan kursi kendaraan.`
  if (!days.value.length) return 'Pilih minimal satu hari.'
  const off = all.value.filter((i) => !days.value.includes(i)).map((i) => props.trip.days[i]?.date || `Hari ${i + 1}`)
  const offTxt = off.length ? ` ${off.length > 3 ? off.length + ' hari lain' : off.join(', ')} tidak dihitung, termasuk biaya dan kursi kendaraan hari itu.` : ''
  if (answer.value === 'm') return `Tampil sebagai "mungkin" di ${days.value.length} hari, tapi belum dihitung (biaya, kursi) sampai jawabannya Ikut.`
  const n = days.value.reduce((s, i) => s + (props.trip.days[i]?.acts || []).filter((a) => !a.participants || a.participants.includes(props.memberId)).length, 0)
  return `${yourActs} menyesuaikan: ikut ${n} kegiatan di ${days.value.length} hari.${offTxt}`
})
const lost = computed(() => {
  if (!props.open) return null
  const e = preview(props.memberId, answer.value, withDays.value ? days.value : [])
  const acts = [...new Set(e.acts)]
  if (!acts.length && !e.seats) return null
  return [acts.length ? `keluar dari ${acts.join(', ')}` : '', e.seats ? 'kursinya di kendaraan dilepas' : ''].filter(Boolean).join(', ')
})

const busy = ref(false)
async function submit() {
  if (withDays.value && !days.value.length) return
  busy.value = true
  const ok = await save(props.memberId, answer.value, withDays.value ? days.value : [], note.value)
  busy.value = false
  if (ok) {
    model.value = false
    emit('saved')
  }
}
function notNow() {
  model.value = false
  emit('later')
}
</script>

<template>
  <CoreDialog v-model:open="model" side="center" :width="480" :title="title" top>
    <div class="flex flex-col gap-4">
      <p class="text-[14px] text-ink-2 -mt-1">
        {{ trip.name }}<template v-if="trip.dates"> · {{ trip.dates }}</template>
      </p>

      <div class="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Jawaban">
        <button
          v-for="o in OPTS"
          :key="o.v"
          role="radio"
          :aria-checked="answer === o.v"
          class="flex items-center justify-center gap-[6px] rounded-field border-[1.5px] py-[11px] text-[15px] font-700 transition-colors"
          :class="answer === o.v
            ? (o.v === 'y' ? 'bg-teal-600 border-teal-600 text-white' : o.v === 'm' ? 'bg-teal-100 border-teal-600 text-teal-700' : 'bg-sand-100 border-ink-2 text-ink')
            : 'bg-white border-sand-line text-ink-2 hover:border-teal-600'"
          @click="answer = o.v"
        >
          <i :class="o.icon" class="text-[16px]" aria-hidden="true" /> {{ o.label }}
        </button>
      </div>

      <div v-if="withDays">
        <div class="flex items-center justify-between gap-2 mb-2">
          <span class="eyebrow">{{ self ? 'Hari yang kamu ikut' : 'Hari yang diikuti' }}</span>
          <button v-if="!allOn" class="text-[13px] font-700 text-teal-700 hover:underline" @click="days = [...all]">Semua hari</button>
        </div>
        <div class="flex flex-wrap gap-[6px]">
          <button
            v-for="(d, i) in trip.days"
            :key="i"
            class="flex flex-col items-center min-w-[54px] rounded-[12px] border-[1.5px] px-[8px] py-[6px] transition-colors"
            :class="days.includes(i) ? 'border-teal-600 bg-teal-100 text-teal-700' : 'border-dashed border-sand-line3 bg-white text-muted line-through decoration-1'"
            :aria-pressed="days.includes(i)"
            :aria-label="(d.long || d.date) + (days.includes(i) ? ', ikut' : ', tidak ikut')"
            @click="toggleDay(i)"
          >
            <span class="text-[11.5px] font-700 leading-tight">{{ (d.date || '').split(',')[0] || 'Hari' }}</span>
            <span class="money text-[15px] font-800 leading-tight">{{ (d.date || '').match(/\d+/)?.[0] || i + 1 }}</span>
          </button>
        </div>
        <p class="text-[12px] text-muted mt-2">Ketuk hari yang tidak ikut. Hari di tengah boleh dilewati.</p>
      </div>

      <label class="flex flex-col gap-[6px]">
        <span class="eyebrow">Catatan (opsional)</span>
        <input v-model="note" class="field" maxlength="200" placeholder="mis. nyusul hari kedua, pulang lebih awal">
      </label>

      <div class="rounded-field bg-sand-100 px-[12px] py-[10px] text-[13px] text-ink-2 flex gap-2">
        <i class="i-lucide-calendar-check text-[16px] text-teal-700 shrink-0 mt-[1px]" aria-hidden="true" />
        <span>{{ impact }}<template v-if="lost"> Sekarang: {{ lost }}.</template></span>
      </div>
    </div>
    <template #footer>
      <div class="flex items-center justify-end gap-2">
        <CoreButton v-if="later" variant="ghost" class="!py-[9px] !text-[14px]" @click="notNow">Nanti saja</CoreButton>
        <CoreButton class="!py-[9px] !text-[14px]" :disabled="busy || (withDays && !days.length)" @click="submit">Simpan jawaban</CoreButton>
      </div>
    </template>
  </CoreDialog>
</template>
