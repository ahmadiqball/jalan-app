<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { presenceOf, usesAnswers } from '#shared/utils/presence'
import { headcount, shortName } from '~/utils/transport'

/** "N orang ikut hari ini" above the day's activities: who counts today, who
 *  might come, who hasn't answered. Answers are given per person (popup), so
 *  this row only reads them and opens the full list. */
const props = defineProps<{ trip: Trip; dayIdx: number }>()
const ui = useUiStore()
const { me } = usePresence(() => props.trip)

const count = computed(() => headcount(props.trip, props.dayIdx))
const asking = computed(() => usesAnswers(props.trip))
const here = computed(() => props.trip.members.filter((m) => presenceOf(props.trip, props.dayIdx, m.id) === 'y'))
const away = computed(() => props.trip.members.filter((m) => m.rsvp && presenceOf(props.trip, props.dayIdx, m.id) === 'n'))
const sub = computed(() => {
  const c = count.value
  const parts: string[] = []
  if (c.maybe) parts.push(`${c.maybe} mungkin`)
  if (c.unanswered) parts.push(`${c.unanswered} belum jawab`)
  if (away.value.length) parts.push(away.value.length <= 2 ? `${away.value.map((m) => shortName(m.name)).join(', ')} tidak ikut hari ini` : `${away.value.length} tidak ikut hari ini`)
  return parts.join(' · ')
})
</script>

<template>
  <div class="flex items-center gap-3 rounded-card border border-sand-line bg-white px-[12px] py-[9px]">
    <div class="flex shrink-0">
      <CoreAvatar v-for="(m, i) in here.slice(0, 5)" :key="m.id" :name="m.name" :size="28" class="!border-2 !border-white" :class="i ? '-ml-[9px]' : ''" />
      <span v-if="here.length > 5" class="-ml-[9px] w-[28px] h-[28px] rounded-full border-2 border-white bg-sand-100 text-[11px] font-700 text-ink-2 flex items-center justify-center">+{{ here.length - 5 }}</span>
    </div>
    <div class="flex-1 min-w-0">
      <div class="text-[14px] font-700">{{ count.in }} orang ikut hari ini</div>
      <div v-if="asking && sub" class="text-[12px] text-muted truncate">{{ sub }}</div>
    </div>
    <button
      v-if="me && asking && !me.rsvp"
      class="shrink-0 rounded-pill bg-teal-100 text-teal-700 px-[13px] py-[6px] text-[13px] font-700 hover:bg-teal-deep"
      @click="ui.answerFor = me.id"
    >
      Kamu ikut?
    </button>
    <button v-else class="shrink-0 rounded-pill border border-sand-line px-[13px] py-[6px] text-[13px] font-600 hover:border-teal-600" @click="ui.presenceOpen = true">Lihat</button>
  </div>
</template>
