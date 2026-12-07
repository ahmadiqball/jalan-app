<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { presenceOf, usesAnswers } from '#shared/utils/presence'
import { shortName } from '~/utils/transport'

/** Ringkasan card "Siapa ikut": how many answered what, then person × day
 *  (solid = ikut, striped = mungkin, dashed = belum jawab). Who hasn't answered
 *  gets a reminder link to copy. Opens the full list. */
const props = defineProps<{ trip: Trip }>()
const ui = useUiStore()
const { flash } = useToast()
const localePath = useLocalePath()
const { me, editor } = usePresence(() => props.trip)

const asking = computed(() => usesAnswers(props.trip))
const counts = computed(() => {
  const c = { y: 0, m: 0, n: 0, q: 0 }
  for (const m of props.trip.members) c[(m.rsvp || 'q') as 'y']++
  return c
})
const pending = computed(() => props.trip.members.filter((m) => !m.rsvp))
const MAX = 8
const people = computed(() => {
  const ORDER: Record<string, number> = { y: 0, m: 1, q: 2 }
  return props.trip.members
    .map((m, i) => ({ m, i, s: m.rsvp || 'q' }))
    .filter((r) => r.s !== 'n')
    .sort((a, b) => ORDER[a.s]! - ORDER[b.s]! || a.i - b.i)
})
const perDay = computed(() => props.trip.days.map((_, i) => props.trip.members.filter((m) => presenceOf(props.trip, i, m.id) === 'y').length))
const dayNum = (i: number) => (props.trip.days[i]?.date || '').match(/\d+/)?.[0] || String(i + 1)
const cell = (id: string, i: number) => presenceOf(props.trip, i, id)

async function remind() {
  const url = location.origin + localePath(`/trip/${props.trip.id}/overview`)
  const text = `Isi dulu ya, ikut trip ${props.trip.name} hari apa saja: ${url}`
  try {
    await navigator.clipboard.writeText(text)
    flash('Tautan disalin. Kirim ke yang belum jawab.')
  } catch {
    flash('Tidak bisa menyalin di browser ini')
  }
}
function start() {
  if (me.value) ui.answerFor = me.value.id
  else ui.presenceOpen = true
}
</script>

<template>
  <section class="flat" aria-labelledby="ov-who">
    <div class="flex items-center justify-between gap-3">
      <h2 id="ov-who" class="font-display text-[20px] font-600">Siapa ikut</h2>
      <button class="min-h-11 inline-flex items-center text-[14px] font-600 text-teal-700 hover:text-teal-600" @click="ui.presenceOpen = true">
        {{ editor || me ? 'Lihat semua & ubah' : 'Lihat semua' }}
      </button>
    </div>

    <!-- nobody asked yet: everyone counts every day -->
    <template v-if="!asking">
      <p class="text-[14px] text-ink-2 mt-1">Semua {{ trip.members.length }} orang dihitung ikut setiap hari.</p>
      <div v-if="editor && trip.members.length > 1" class="mt-3 rounded-field bg-sand-100 p-[12px] flex flex-col sm:flex-row sm:items-center gap-3">
        <p class="flex-1 text-[13px] text-ink-2">Ada yang tidak ikut semua hari? Tanya tiap orang. Setelah itu yang belum menjawab tidak dihitung sampai menjawab.</p>
        <CoreButton class="!py-[9px] !text-[14px] shrink-0" @click="start">Tanya siapa ikut</CoreButton>
      </div>
    </template>

    <template v-else>
      <div class="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-[14px]">
        <span><b class="money text-[22px] font-display">{{ counts.y }}</b> ikut</span>
        <span v-if="counts.m"><b class="money text-[22px] font-display">{{ counts.m }}</b> mungkin</span>
        <span v-if="counts.q" class="text-warn-fg"><b class="money text-[22px] font-display">{{ counts.q }}</b> belum jawab</span>
        <span v-if="counts.n" class="text-muted"><b class="money text-[22px] font-display">{{ counts.n }}</b> tidak ikut</span>
      </div>

      <div class="mt-3 overflow-x-auto -mx-1 px-1">
        <table class="who" :aria-label="'Siapa ikut per hari'">
          <thead>
            <tr>
              <th scope="col" class="nm"><span class="sr-only">Nama</span></th>
              <th v-for="(d, i) in trip.days" :key="i" scope="col" :title="d.long || d.date"><span class="money">{{ dayNum(i) }}</span></th>
            </tr>
          </thead>
          <tbody>
            <tr class="tot">
              <th scope="row" class="nm">Ikut</th>
              <td v-for="(n, i) in perDay" :key="i" class="money">{{ n }}</td>
            </tr>
            <tr v-for="r in people.slice(0, MAX)" :key="r.m.id">
              <th scope="row" class="nm" :class="r.s === 'q' ? 'text-muted' : ''">{{ shortName(r.m.name) }}</th>
              <td v-for="(d, i) in trip.days" :key="i" :aria-label="d.date + ': ' + ({ y: 'ikut', m: 'mungkin', n: 'tidak', q: 'belum jawab' } as const)[cell(r.m.id, i)]">
                <span class="bar" :class="'b-' + cell(r.m.id, i)" />
              </td>
            </tr>
          </tbody>
        </table>
        <button v-if="people.length > MAX" class="text-[13px] font-600 text-teal-700 hover:underline mt-1" @click="ui.presenceOpen = true">+{{ people.length - MAX }} lagi</button>
      </div>

      <div v-if="pending.length" class="mt-3 flex flex-col items-start gap-[6px] rounded-field bg-warn-bg px-[12px] py-[9px]">
        <span class="text-[13px] text-ink-2"><b>Belum jawab:</b> {{ pending.map((m) => shortName(m.name)).join(', ') }}</span>
        <button class="inline-flex items-center gap-[6px] text-[13px] font-700 text-teal-700 hover:underline" @click="remind">
          <i class="i-lucide-link text-[14px]" aria-hidden="true" /> Salin tautan untuk mengingatkan
        </button>
      </div>
      <button v-if="me && !me.rsvp" class="mt-3 w-full min-h-11 rounded-field bg-teal-100 text-teal-700 text-[14px] font-700 hover:bg-teal-deep" @click="ui.answerFor = me.id">
        Kamu ikut? Isi jawabanmu
      </button>
    </template>
  </section>
</template>

<style scoped>
.who { border-collapse: separate; border-spacing: 3px 4px; font-size: 12.5px; }
.who th, .who td { padding: 0; text-align: center; font-weight: 700; }
.who thead th { font-size: 11.5px; color: #5E6E71; min-width: 26px; }
.who .nm { text-align: left; font-weight: 600; padding-right: 8px; white-space: nowrap; max-width: 110px; overflow: hidden; text-overflow: ellipsis; position: sticky; left: 0; background: #fff; z-index: 1; }
.who .tot th, .who .tot td { font-size: 12px; color: #0A4F55; padding-bottom: 2px; }
.bar { display: block; height: 14px; border-radius: 5px; min-width: 26px; }
.b-y { background: #0E6E76; }
.b-m { background: repeating-linear-gradient(135deg, #E9B530 0 4px, #FBEEDD 4px 8px); }
.b-q { border: 1.5px dashed #D8D0BB; }
.b-n { background: transparent; }
</style>
