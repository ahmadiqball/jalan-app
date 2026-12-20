<script setup lang="ts">
import type { Activity, Trip } from '~/types/domain'
import { isTransport, legMissing, rideInfo, KIND_ICON } from '~/utils/transport'
import { tone, iconFor, catLabel } from '~/utils/categories'
import { durLabel, rp } from '~/utils/format'

const props = defineProps<{ act: Activity; tripId: string; people: number; selected?: boolean; template?: boolean; trip?: Trip; dayIdx?: number }>()
const ui = useUiStore()
const trips = useTripsStore()
const { flash } = useToast()
const { confirm } = useConfirm()
const { t } = useI18n()

const tn = computed(() => tone(props.act.cat))
const icon = computed(() => iconFor(props.act.cat))
// a Transport activity reads as a route: "Hotel → Bandara"
const transport = computed(() => isTransport(props.act) && !!props.trip)
const routeLine = computed(() => (transport.value && props.act.from?.trim() ? props.act.from.trim() + ' → ' + (props.act.place || '…') : ''))
const meta = computed(() => {
  const where = routeLine.value ? '' : props.act.place
  return catLabel(props.act.cat) + (props.act.dur ? ' · ' + durLabel(props.act.dur) : '') + (where ? ' · ' + where : '')
})
const rideChips = computed(() =>
  transport.value && props.trip
    ? (props.act.rides || []).map((r) => {
        const i = rideInfo(props.trip!, r)
        return { id: r.id, icon: KIND_ICON[i.kind], label: i.name + (i.seats != null ? ` ${r.people.length}/${i.seats}` : '') }
      })
    : [],
)
const missing = computed(() => (transport.value && props.trip ? legMissing(props.trip, { dayIdx: props.dayIdx ?? 0, act: props.act }).length : 0))

// Rute Kelana: what still needs the curator before the route goes live. Only stops taken
// from Kurasi need a "Kenapa ke sini"; a flight or a check-in added by hand does not.
const missingWhy = computed(() => !!props.template && !!props.act.guidePlaceId && !props.act.why?.trim())
const missingCredit = computed(() => !!props.template && !!props.act.photo && !props.act.photoCredit?.trim())

async function del() {
  const ok = await confirm({
    title: t('confirm.delActTitle'),
    message: t('confirm.delActMsg', { title: props.act.title || props.act.cat }),
    confirmLabel: t('confirm.delActCta'),
    danger: true,
  })
  if (!ok) return
  trips.deleteActivity(props.tripId, props.act.id)
  if (ui.activityId === props.act.id) ui.selectActivity(null)
  flash('Aktivitas dihapus')
}
</script>

<template>
  <div
    class="relative group bg-white rounded-card transition-all hover:shadow-card"
    :style="{ border: `1px solid ${selected ? '#0E6E76' : '#EDE9DA'}` }"
  >
    <!-- stretched click layer: opens the detail sheet -->
    <button class="absolute inset-0 z-0 rounded-card" :aria-label="`Buka ${act.title || act.cat}`" @click="ui.selectActivity(act.id)" />

    <div class="relative z-[1] p-[12px_13px] md:p-[14px_16px] flex items-center gap-3 pointer-events-none">
      <div class="w-[36px] h-[36px] md:w-[38px] md:h-[38px] shrink-0 rounded-[11px] flex items-center justify-center" :style="{ background: tn[0], color: tn[1] }">
        <i :class="icon" class="text-[16px] md:text-[20px]" />
      </div>
      <div class="flex-1 min-w-0">
        <!-- time + title on one line so the title keeps the width -->
        <div class="flex items-baseline gap-2 min-w-0">
          <span class="money text-[12px] font-700 text-teal-700 shrink-0">{{ act.time || '–' }}</span>
          <span class="text-[14px] md:text-[16px] font-700 truncate">{{ act.title || 'Tanpa judul' }}</span>
        </div>
        <div v-if="routeLine" class="text-[13px] md:text-[14px] font-600 text-ink-2 mt-[1px]">{{ routeLine }}</div>
        <div class="text-[12px] md:text-[14px] text-muted truncate mt-[1px]">{{ meta }}</div>
        <div v-if="rideChips.length || missing" class="flex flex-wrap gap-[5px] mt-[6px]">
          <span v-for="c in rideChips" :key="c.id" class="inline-flex items-center gap-[5px] rounded-pill bg-sand-100 px-[9px] py-[2px] text-[12px] font-600 text-ink-2">
            <i :class="c.icon" class="text-[13px] text-teal-700" aria-hidden="true" />{{ c.label }}
          </span>
          <span v-if="missing" class="inline-flex items-center gap-1 text-[12px] font-700 text-warn-fg"><i class="i-lucide-user-x text-[13px]" aria-hidden="true" />{{ missing }} belum dapat kendaraan</span>
        </div>
        <div v-if="missingWhy || missingCredit" class="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-[12px] font-600 text-warn-fg">
          <span v-if="missingWhy" class="inline-flex items-center gap-1"><i class="i-lucide-alert-circle text-[14px]" aria-hidden="true" /> "Kenapa ke sini" belum diisi</span>
          <span v-if="missingCredit" class="inline-flex items-center gap-1"><i class="i-lucide-image-off text-[14px]" aria-hidden="true" /> Kredit foto belum diisi</span>
        </div>
      </div>
      <div class="text-right shrink-0">
        <!-- actual spend differs from the plan: show actual, plan struck-through -->
        <template v-if="act.paid && act.actual != null && act.actual !== act.cost">
          <div class="money text-[12px] text-muted line-through leading-tight">{{ rp(act.cost) }}</div>
          <div class="money text-[14px] md:text-[14px] font-600 text-ink leading-tight">{{ rp(act.actual) }}</div>
          <div class="text-[12px] md:text-[12px] font-600 mt-[1px] text-teal-700">Dibayar</div>
        </template>
        <template v-else>
          <div class="money text-[14px] md:text-[14px] font-600" :class="act.cost && act.paid ? 'text-ink' : 'text-muted'">
            {{ act.cost ? rp(act.cost) : '–' }}
          </div>
          <div v-if="act.cost" class="text-[12px] md:text-[12px] font-600 mt-[1px]" :class="act.paid ? 'text-teal-700' : 'text-muted'">
            {{ act.paid ? 'Dibayar' : 'Rencana' }}
          </div>
        </template>
      </div>
      <!-- delete: revealed on hover / focus, always tappable on touch -->
      <button
        class="pointer-events-auto shrink-0 w-[30px] h-[30px] -mr-1 rounded-full flex items-center justify-center text-muted hover:text-warn-fg hover:bg-warn-bg opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 transition-opacity"
        title="Hapus aktivitas"
        aria-label="Hapus aktivitas"
        @click="del"
      >
        <i class="i-lucide-trash-2 text-[16px]" />
      </button>
    </div>
  </div>
</template>
