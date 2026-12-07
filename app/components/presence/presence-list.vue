<script setup lang="ts">
import type { Member, Trip } from '~/types/domain'
import { answerDays, usesAnswers } from '#shared/utils/presence'

/** "Siapa ikut", the full list: each member's answer, their days and note.
 *  Filters chase who hasn't answered. Owners and editors can fill in anyone
 *  (members without an account too); others only themselves. */
const props = defineProps<{ open: boolean; trip: Trip }>()
const emit = defineEmits<{ 'update:open': [boolean] }>()
const ui = useUiStore()
const { me, canAnswer, editor } = usePresence(() => props.trip)
const model = computed({ get: () => props.open, set: (v) => emit('update:open', v) })

const filter = ref<'all' | 'q' | 'm'>('all')
watch(() => props.open, (o) => { if (o) filter.value = 'all' })

const asking = computed(() => usesAnswers(props.trip))
const status = (m: Member) => (asking.value ? m.rsvp || 'q' : 'y')
const LABEL: Record<string, string> = { y: 'Ikut', m: 'Mungkin', n: 'Tidak ikut', q: 'Belum jawab' }
const PILL: Record<string, string> = { y: 'bg-teal-100 text-teal-700', m: 'bg-[#FBEEDD] text-[#8A5A14]', n: 'bg-sand-100 text-muted', q: 'bg-warn-bg text-warn-fg' }

const counts = computed(() => {
  const c = { y: 0, m: 0, n: 0, q: 0 }
  for (const m of props.trip.members) c[status(m) as 'y']++
  return c
})
// me first, then who still has to answer, then the rest in member order
const ORDER: Record<string, number> = { q: 0, m: 1, y: 2, n: 3 }
const rows = computed(() =>
  props.trip.members
    .map((m, i) => ({ m, i, s: status(m) }))
    .filter((r) => filter.value === 'all' || r.s === filter.value)
    .sort((a, b) => Number(b.m.id === me.value?.id) - Number(a.m.id === me.value?.id) || ORDER[a.s]! - ORDER[b.s]! || a.i - b.i)
    .map((r) => ({ ...r, days: new Set(asking.value ? answerDays(props.trip, r.m.id) : props.trip.days.map((_, i) => i)) })),
)
const dayNum = (i: number) => (props.trip.days[i]?.date || '').match(/\d+/)?.[0] || String(i + 1)

function answer(id: string) {
  ui.answerFor = id
}
</script>

<template>
  <CoreDialog v-model:open="model" :width="500" title="Siapa ikut">
    <div class="flex flex-col">
      <p v-if="!asking" class="rounded-field bg-sand-100 px-[12px] py-[10px] text-[13px] text-ink-2 mb-3">
        Belum ada yang menjawab, jadi semua orang dihitung ikut setiap hari.
        <template v-if="editor">Setelah ada jawaban pertama, yang belum menjawab tidak dihitung sampai menjawab.</template>
      </p>

      <div class="flex flex-wrap gap-[6px] mb-2" role="tablist" aria-label="Saring">
        <button
          v-for="f in ([['all', 'Semua', trip.members.length], ['q', 'Belum jawab', counts.q], ['m', 'Mungkin', counts.m]] as const)"
          :key="f[0]"
          role="tab"
          :aria-selected="filter === f[0]"
          class="rounded-pill border px-[12px] py-[5px] text-[13px] font-600 transition-colors"
          :class="filter === f[0] ? 'bg-ink border-ink text-white' : 'bg-white border-sand-line text-ink-2 hover:border-teal-600'"
          @click="filter = f[0]"
        >
          {{ f[1] }} <span class="money opacity-70">{{ f[2] }}</span>
        </button>
      </div>

      <div v-for="r in rows" :key="r.m.id" class="flex items-start gap-[10px] py-[11px] border-b border-sand-line last:border-b-0">
        <CoreAvatar :name="r.m.name" :size="32" />
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <b class="text-[14.5px] truncate">{{ r.m.name }}<span v-if="r.m.id === me?.id" class="font-500 text-muted"> (kamu)</span></b>
            <span class="text-[11.5px] font-700 rounded-pill px-[8px] py-[1px]" :class="PILL[r.s]">{{ LABEL[r.s] }}</span>
          </div>
          <div v-if="r.m.note" class="text-[12.5px] text-muted mt-[2px]">{{ r.m.note }}</div>
          <div v-if="r.s === 'y' || r.s === 'm'" class="flex flex-wrap gap-[4px] mt-[6px]" :aria-label="'Hari: ' + [...r.days].map((i) => trip.days[i]?.date).join(', ')">
            <span
              v-for="(d, i) in trip.days"
              :key="i"
              class="money min-w-[26px] text-center rounded-[7px] px-[5px] py-[1px] text-[11.5px] font-700"
              :class="r.days.has(i) ? (r.s === 'y' ? 'bg-teal-600 text-white' : 'bg-[#FBEEDD] text-[#8A5A14]') : 'border border-dashed border-sand-line3 text-muted'"
              :title="d.date"
            >{{ dayNum(i) }}</span>
          </div>
        </div>
        <template v-if="canAnswer(r.m.id)">
          <button
            v-if="r.s === 'q'"
            class="shrink-0 rounded-pill bg-teal-100 text-teal-700 px-[12px] py-[6px] text-[13px] font-700 hover:bg-teal-deep"
            @click="answer(r.m.id)"
          >
            Isi jawaban
          </button>
          <button
            v-else
            class="shrink-0 rounded-pill border border-sand-line bg-white px-[12px] py-[6px] text-[13px] font-600 hover:border-teal-600"
            :aria-label="'Ubah jawaban ' + r.m.name"
            @click="answer(r.m.id)"
          >
            Ubah
          </button>
        </template>
      </div>
      <p v-if="!rows.length" class="text-[14px] text-muted py-4 text-center">Tidak ada.</p>
    </div>
  </CoreDialog>
</template>
