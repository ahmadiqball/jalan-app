<script setup lang="ts">
import type { Member, Payer } from '~/types/domain'
import { rp, shortRp, groupDigits } from '~/utils/format'
import { evenPayers, fitPayers, type ShareMode, type ShareState } from '#shared/utils/split'

/**
 * Who paid + who it's for, for one expense. Collapsed it reads as two summary
 * rows ("Dibayar Kamu", "Dibagi rata 3 orang"); each opens in place to change it.
 * Payers are whole-rupiah amounts that must add up to `total`: toggling a payer
 * re-splits evenly, typing one amount auto-fills the remainder into another.
 * Who it's for has three modes: Rata (equal), Beda-beda (an amount each; people
 * left empty split what's left) and Bagi nanti (decide later).
 */
const props = defineProps<{ members: Member[]; total: number; meId: string; openShare?: boolean }>()
const payers = defineModel<Payer[]>('payers', { required: true })
const share = defineModel<ShareState>('share', { required: true })
const { t } = useI18n()
const uid = useId()

const panel = ref<'pay' | 'share' | null>(props.openShare ? 'share' : null)
function toggle(p: 'pay' | 'share') {
  panel.value = panel.value === p ? null : p
}

const nameOf = (id: string) => (id === props.meId ? t('app.expenses.you') : props.members.find((m) => m.id === id)?.name || '')
const firstName = (id: string) => nameOf(id).split(' ')[0] || ''
// avatars always show the real name's initials, never "Kamu"
const realName = (id: string) => props.members.find((m) => m.id === id)?.name || ''

/* ---- payers ---- */
// keep member order so the list and the "fills the rest" rule stay predictable
const payerIds = computed(() => props.members.map((m) => m.id).filter((id) => payers.value.some((p) => p.id === id)))
const amountOf = (id: string) => payers.value.find((p) => p.id === id)?.amount ?? 0
const paidSum = computed(() => payers.value.reduce((n, p) => n + p.amount, 0))
const gap = computed(() => props.total - paidSum.value)

// a new total re-scales what each payer put in, keeping their proportions
watch(() => props.total, (v) => {
  if (payers.value.length) payers.value = fitPayers(payers.value, v)
})

function togglePayer(id: string) {
  const on = payerIds.value.includes(id)
  if (on && payerIds.value.length === 1) return // someone always paid
  const ids = on ? payerIds.value.filter((x) => x !== id) : props.members.map((m) => m.id).filter((x) => x === id || payerIds.value.includes(x))
  payers.value = evenPayers(ids, props.total)
}
function setAmount(id: string, v: number) {
  const ids = payerIds.value
  // the remainder lands on the last other payer, so typing one amount finishes the split
  const filler = [...ids].reverse().find((x) => x !== id)
  const fixed = ids.filter((x) => x !== id && x !== filler).reduce((n, x) => n + amountOf(x), 0)
  payers.value = ids.map((x) => ({
    id: x,
    amount: x === id ? v : x === filler ? Math.max(0, props.total - v - fixed) : amountOf(x),
  }))
}
const pct = (n: number) => (props.total ? Math.round((n / props.total) * 100) : 0)

const payLabel = computed(() => {
  const ids = payerIds.value
  if (ids.length === 1) return t('app.expenses.paidBy', { name: nameOf(ids[0]!) })
  if (ids.length === 2) return t('app.expenses.paidByTwo', { a: firstName(ids[0]!), b: firstName(ids[1]!) })
  return t('app.expenses.paidByMany', { n: ids.length })
})
const paySub = computed(() =>
  payerIds.value.length > 1 ? payerIds.value.map((id) => `${firstName(id)} ${pct(amountOf(id))}%`).join(' · ') : rp(props.total),
)
const status = computed(() => {
  if (gap.value === 0) return { ok: true, text: t('app.expenses.payExact', { amount: rp(props.total) }) }
  return gap.value > 0
    ? { ok: false, text: t('app.expenses.payShort', { amount: rp(gap.value) }) }
    : { ok: false, text: t('app.expenses.payOver', { amount: rp(-gap.value) }) }
})
const SEG = ['bg-teal-600', 'bg-teal-soft2', 'bg-teal-700']

/* ---- who it's for ---- */
const allIds = computed(() => props.members.map((m) => m.id))
const mode = computed(() => share.value.mode)
const sharerIds = computed(() => {
  const src = mode.value === 'custom' ? (share.value.shares || []).map((s) => s.id) : share.value.participants || []
  const kept = allIds.value.filter((id) => src.includes(id))
  return kept.length ? kept : allIds.value
})
const asParticipants = (ids: string[]) => (ids.length === allIds.value.length ? undefined : ids)

// Beda-beda: amounts the user typed stay fixed; everyone left empty splits the rest
const typed = ref(new Set<string>(share.value.mode === 'custom' ? (share.value.shares || []).map((s) => s.id) : []))
const shareOf = (id: string) => share.value.shares?.find((s) => s.id === id)?.amount ?? 0
function customShares(ids: string[], fixed: Record<string, number>) {
  const typedSum = ids.filter((id) => typed.value.has(id)).reduce((n, id) => n + (fixed[id] || 0), 0)
  const auto = evenPayers(ids.filter((id) => !typed.value.has(id)), Math.max(0, props.total - typedSum))
  return ids.map((id) => ({ id, amount: typed.value.has(id) ? fixed[id] || 0 : auto.find((a) => a.id === id)?.amount ?? 0 }))
}
function setCustom(ids: string[], fixed: Record<string, number> = Object.fromEntries(ids.map((id) => [id, shareOf(id)]))) {
  share.value = { mode: 'custom', participants: asParticipants(ids), shares: customShares(ids, fixed) }
}
function setShare(id: string, v: number) {
  // an emptied field goes back to splitting what's left
  if (v > 0) typed.value.add(id)
  else typed.value.delete(id)
  setCustom(sharerIds.value, { ...Object.fromEntries(sharerIds.value.map((x) => [x, shareOf(x)])), [id]: v })
}
// a new total flows into the people left empty; typed amounts stay as typed
watch(() => props.total, () => { if (mode.value === 'custom') setCustom(sharerIds.value) })

function setMode(m: ShareMode) {
  if (m === mode.value) return
  if (m === 'custom') {
    typed.value = new Set()
    setCustom(sharerIds.value)
  } else {
    share.value = { mode: m, participants: asParticipants(sharerIds.value) }
  }
}
function toggleSharer(id: string) {
  const cur = sharerIds.value
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : allIds.value.filter((x) => x === id || cur.includes(x))
  if (!next.length) return
  if (mode.value === 'custom') {
    typed.value.delete(id)
    setCustom(next)
  } else {
    share.value = { mode: mode.value, participants: asParticipants(next) }
  }
}

const shareSum = computed(() => (share.value.shares || []).reduce((n, s) => n + s.amount, 0))
const shareGap = computed(() => props.total - shareSum.value)
const allTyped = computed(() => sharerIds.value.every((id) => typed.value.has(id)))
const shareStatus = computed(() => {
  if (shareGap.value === 0) return { ok: true, text: t('app.expenses.payExact', { amount: rp(props.total) }) }
  return shareGap.value > 0
    ? { ok: false, text: t('app.expenses.shareShort', { amount: rp(shareGap.value) }) }
    : { ok: false, text: t('app.expenses.shareOver', { amount: rp(-shareGap.value) }) }
})
// typed menu prices + a total that includes tax/service: spread the gap by what each ordered
function fitToTotal() {
  share.value = { ...share.value, shares: fitPayers((share.value.shares || []).filter((s) => s.amount > 0), props.total) }
  typed.value = new Set((share.value.shares || []).map((s) => s.id))
}

const shareLabel = computed(() => {
  if (mode.value === 'later') return t('app.expenses.splitLater')
  if (mode.value === 'custom') return t('app.expenses.splitCustom', { n: sharerIds.value.length })
  return sharerIds.value.length === allIds.value.length
    ? t('app.expenses.splitAll', { n: sharerIds.value.length })
    : t('app.expenses.splitEven', { n: sharerIds.value.length })
})
const shareSub = computed(() => {
  if (mode.value === 'later') return t('app.expenses.splitLaterSub')
  if (mode.value === 'custom') return sharerIds.value.map((id) => `${firstName(id)} ${shortRp(shareOf(id))}`).join(' · ')
  return t('app.expenses.perHead', { amount: rp(Math.round(props.total / sharerIds.value.length)) })
})
const MODES: { v: ShareMode; k: string }[] = [
  { v: 'even', k: 'modeEven' },
  { v: 'custom', k: 'modeCustom' },
  { v: 'later', k: 'modeLater' },
]
</script>

<template>
  <div class="rounded-card border border-sand-line2 bg-white">
    <!-- who paid -->
    <button
      type="button"
      class="w-full min-h-14 flex items-center gap-3 px-3 py-2 text-left rounded-t-card outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
      :aria-expanded="panel === 'pay'"
      :aria-controls="uid + '-pay'"
      @click="toggle('pay')"
    >
      <span class="flex shrink-0" aria-hidden="true">
        <CoreAvatar v-for="(id, i) in payerIds.slice(0, 3)" :key="id" :name="realName(id)" :size="30" class="ring-2 ring-white" :class="i ? '-ml-2' : ''" />
      </span>
      <span class="flex-1 min-w-0">
        <span class="block text-[14px] font-600 leading-tight truncate">{{ payLabel }}</span>
        <span class="block text-[12px] leading-tight mt-1 money truncate" :class="status.ok ? 'text-muted' : 'text-warn-fg font-600'">{{ status.ok ? paySub : status.text }}</span>
      </span>
      <i class="i-lucide-chevron-down text-[16px] text-muted shrink-0 transition-transform duration-200 motion-reduce:transition-none" :class="panel === 'pay' ? 'rotate-180' : ''" aria-hidden="true" />
    </button>
    <div v-if="panel === 'pay'" :id="uid + '-pay'" class="px-3 pb-3 border-t border-sand-line">
      <p class="text-[13px] font-600 text-ink-2 pt-3">{{ $t('app.expenses.whoPaid') }}</p>
      <p v-if="payerIds.length > 1" class="text-[12px] text-muted mt-1">{{ $t('app.expenses.payHint') }}</p>
      <ul class="mt-1">
        <li v-for="m in members" :key="m.id" class="flex items-center gap-3 min-h-12">
          <label class="flex items-center gap-3 flex-1 min-w-0 py-2 cursor-pointer">
            <CoreCheckbox :model-value="payerIds.includes(m.id)" @update:model-value="togglePayer(m.id)" />
            <CoreAvatar :name="m.name" :size="28" aria-hidden="true" />
            <span class="text-[14px] truncate">{{ m.name }}<span v-if="m.id === meId" class="text-muted"> ({{ $t('app.expenses.youTag') }})</span></span>
          </label>
          <CoreMoneyInput
            v-if="payerIds.length > 1 && payerIds.includes(m.id)"
            :model-value="amountOf(m.id)"
            input-class="field money !py-2 !px-3 w-[124px] text-right"
            :aria-label="$t('app.expenses.payAmountFor', { name: m.name })"
            @update:model-value="setAmount(m.id, $event)"
          />
        </li>
      </ul>
      <template v-if="payerIds.length > 1">
        <div class="flex h-2 rounded-full overflow-hidden bg-sand-100 mt-2" aria-hidden="true">
          <span v-for="(id, i) in payerIds" :key="id" class="h-full" :class="SEG[i % SEG.length]" :style="{ width: Math.min(100, pct(amountOf(id))) + '%' }" />
        </div>
        <p class="flex items-center gap-1 text-[13px] font-600 mt-2 money" :class="status.ok ? 'text-teal-700' : 'text-warn-fg'" role="status">
          <i :class="status.ok ? 'i-lucide-check' : 'i-lucide-alert-circle'" class="text-[14px]" aria-hidden="true" />
          {{ status.text }}
        </p>
      </template>
    </div>

    <!-- who it's for -->
    <button
      type="button"
      class="w-full min-h-14 flex items-center gap-3 px-3 py-2 text-left border-t border-sand-line outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-600"
      :class="panel === 'share' ? '' : 'rounded-b-card'"
      :aria-expanded="panel === 'share'"
      :aria-controls="uid + '-share'"
      @click="toggle('share')"
    >
      <span
        class="w-[30px] h-[30px] rounded-full flex items-center justify-center shrink-0"
        :class="mode === 'later' ? 'bg-sand-100 text-ink-2' : 'bg-teal-100 text-teal-700'"
        aria-hidden="true"
      >
        <i :class="mode === 'later' ? 'i-lucide-clock' : 'i-lucide-users'" class="text-[15px]" />
      </span>
      <span class="flex-1 min-w-0">
        <span class="block text-[14px] font-600 leading-tight truncate">{{ shareLabel }}</span>
        <span
          class="block text-[12px] leading-tight mt-1 money truncate"
          :class="mode === 'custom' && !shareStatus.ok ? 'text-warn-fg font-600' : 'text-muted'"
        >{{ mode === 'custom' && !shareStatus.ok ? shareStatus.text : shareSub }}</span>
      </span>
      <i class="i-lucide-chevron-down text-[16px] text-muted shrink-0 transition-transform duration-200 motion-reduce:transition-none" :class="panel === 'share' ? 'rotate-180' : ''" aria-hidden="true" />
    </button>
    <div v-if="panel === 'share'" :id="uid + '-share'" class="px-3 pb-3 border-t border-sand-line">
      <p :id="uid + '-mode'" class="text-[13px] font-600 text-ink-2 pt-3">{{ $t('app.expenses.howSplit') }}</p>
      <!-- three ways to split, as one segmented control -->
      <div class="grid grid-cols-3 gap-1 p-1 mt-2 rounded-pill bg-sand-100" role="radiogroup" :aria-labelledby="uid + '-mode'">
        <button
          v-for="o in MODES"
          :key="o.v"
          type="button"
          role="radio"
          :aria-checked="mode === o.v"
          class="min-h-10 px-1 rounded-pill text-[13px] font-600 leading-tight whitespace-nowrap transition-colors"
          :class="mode === o.v ? 'bg-white text-ink shadow-[0_1px_2px_rgba(16,38,43,.12)]' : 'text-ink-2 hover:text-ink'"
          @click="setMode(o.v)"
        >
          {{ $t('app.expenses.' + o.k) }}
        </button>
      </div>

      <p v-if="mode === 'later'" class="text-[13px] text-ink-2 leading-[1.5] mt-3">{{ $t('app.expenses.laterHint') }}</p>
      <template v-else>
        <p class="text-[12px] text-muted mt-3">{{ mode === 'custom' ? $t('app.expenses.customHint') : $t('app.expenses.forWhom') }}</p>
        <ul class="mt-1">
          <li v-for="m in members" :key="m.id" class="flex items-center gap-3 min-h-12">
            <label class="flex items-center gap-3 flex-1 min-w-0 py-2 cursor-pointer">
              <CoreCheckbox :model-value="sharerIds.includes(m.id)" @update:model-value="toggleSharer(m.id)" />
              <CoreAvatar :name="m.name" :size="28" aria-hidden="true" />
              <span class="flex-1 min-w-0 text-[14px] truncate">{{ m.name }}<span v-if="m.id === meId" class="text-muted"> ({{ $t('app.expenses.youTag') }})</span></span>
            </label>
            <template v-if="sharerIds.includes(m.id)">
              <!-- left empty = splits what's left; the placeholder shows that share -->
              <CoreMoneyInput
                v-if="mode === 'custom'"
                :model-value="typed.has(m.id) ? shareOf(m.id) : 0"
                :placeholder="groupDigits(shareOf(m.id)) || '0'"
                input-class="field money !py-2 !px-3 w-[124px] text-right"
                :aria-label="$t('app.expenses.shareAmountFor', { name: m.name })"
                @update:model-value="setShare(m.id, $event)"
              />
              <span v-else class="money text-[13px] text-muted shrink-0">{{ rp(Math.round(total / sharerIds.length)) }}</span>
            </template>
          </li>
        </ul>
        <p v-if="sharerIds.length === 1 && mode === 'even'" class="text-[12px] text-muted pb-1">{{ $t('app.expenses.pickOne') }}</p>
        <template v-if="mode === 'custom'">
          <p class="flex items-center gap-1 text-[13px] font-600 mt-2 money" :class="shareStatus.ok ? 'text-teal-700' : 'text-warn-fg'" role="status">
            <i :class="shareStatus.ok ? 'i-lucide-check' : 'i-lucide-alert-circle'" class="text-[14px]" aria-hidden="true" />
            {{ shareStatus.text }}
          </p>
          <!-- everyone typed a menu price and the bill is higher: usually tax + service -->
          <div v-if="!shareStatus.ok && allTyped && shareSum > 0" class="mt-2 rounded-field bg-sand-100 p-3">
            <p class="text-[13px] text-ink-2 leading-[1.5]">{{ shareGap > 0 ? $t('app.expenses.gapTaxHint') : $t('app.expenses.gapOverHint') }}</p>
            <button
              type="button"
              class="mt-2 min-h-10 px-4 rounded-pill bg-white border border-sand-line2 text-[13px] font-600 text-teal-700 transition-colors hover:border-teal-600"
              @click="fitToTotal"
            >
              {{ $t('app.expenses.gapFit') }}
            </button>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>
