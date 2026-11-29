<script setup lang="ts">
import type { ExpenseLine, Trip } from '~/types/domain'
import { rp, shortRp } from '~/utils/format'
import { iconFor } from '~/utils/categories'
import { personBreakdown, type Transfer } from '#shared/utils/split'

/**
 * "Kenapa angkanya segini?" for one person: the result first (perlu bayar /
 * dapat kembali), the two numbers it comes from (sudah bayar − tanggungan),
 * who to pay or expect money from, then the expenses behind each number.
 * Opens as a bottom sheet on phones (CoreDialog center).
 */
const props = defineProps<{ trip: Trip; meId: string; transfers: Transfer[]; lines: ExpenseLine[] }>()
const memberId = defineModel<string | null>('memberId', { required: true })
const { t } = useI18n()

const open = computed({ get: () => !!memberId.value, set: (v) => { if (!v) memberId.value = null } })
// keep the last person while the sheet animates out
const shown = ref<string | null>(null)
watch(memberId, (v) => { if (v) shown.value = v }, { immediate: true })

const member = computed(() => props.trip.members.find((m) => m.id === shown.value))
const isMe = computed(() => shown.value === props.meId)
const nameOf = (id: string) => (id === props.meId ? t('app.expenses.you') : (props.trip.members.find((m) => m.id === id)?.name || '').split(' ')[0] || '')
// mid-sentence: "Bayar ke kamu", not "Bayar ke Kamu"
const midName = (id: string) => (id === props.meId ? t('app.expenses.youTag') : nameOf(id))
const b = computed(() => (shown.value ? personBreakdown(props.trip, shown.value) : null))
const lineById = computed(() => Object.fromEntries(props.lines.map((l) => [l.id, l])))
const byDay = <T extends { id: string }>(list: T[]) => [...list].sort((x, y) => (lineById.value[x.id]?.dayIdx ?? 0) - (lineById.value[y.id]?.dayIdx ?? 0))
const owes = computed(() => byDay(b.value?.owes || []))
const paidFor = computed(() => byDay(b.value?.paidFor || []))

const result = computed(() => {
  const n = b.value?.net ?? 0
  if (n < 0) return { label: t('app.expenses.balOwe'), amount: rp(-n), tone: 'text-warn-fg', why: t('app.expenses.detailWhyOwe') }
  if (n > 0) return { label: t('app.expenses.balBack'), amount: rp(n), tone: 'text-teal-700', why: t('app.expenses.detailWhyBack') }
  return { label: t('app.expenses.balEven'), amount: '', tone: 'text-ink', why: t('app.expenses.detailWhyEven') }
})
// the suggested transfers this person is part of
const myTransfers = computed(() =>
  props.transfers
    .filter((x) => x.from === shown.value || x.to === shown.value)
    .map((x) => (x.from === shown.value
      ? { key: x.from + x.to, icon: 'i-lucide-arrow-up-right', text: t('app.expenses.detailPayTo', { name: midName(x.to) }), amount: x.amount }
      : { key: x.from + x.to, icon: 'i-lucide-arrow-down-left', text: t('app.expenses.detailGetFrom', { name: midName(x.from) }), amount: x.amount })),
)

const dayOf = (id: string) => props.trip.days[lineById.value[id]?.dayIdx ?? 0]?.date || ''
function paidByText(payers: string[]) {
  if (payers.length === 1) return t('app.expenses.lineBy', { name: nameOf(payers[0]!) })
  return t('app.expenses.lineByMany', { n: payers.length })
}
function forText(sharers: number, custom: boolean) {
  if (sharers === 1) return t('app.expenses.detailForOne')
  return custom ? t('app.expenses.detailForCustom', { n: sharers }) : t('app.expenses.detailForEven', { n: sharers })
}
</script>

<template>
  <CoreDialog
    v-model:open="open"
    side="center"
    :width="460"
    :title="isMe ? $t('app.expenses.detailTitleMe') : $t('app.expenses.detailTitle', { name: member?.name.split(' ')[0] || '' })"
  >
    <div v-if="b && member" class="flex flex-col gap-4">
      <!-- the answer first, then the two numbers it comes from -->
      <section class="rounded-card bg-paper border border-sand-line p-4" aria-labelledby="pd-result">
        <div class="flex items-baseline justify-between gap-3">
          <h3 id="pd-result" class="text-[14px] font-700" :class="result.tone">{{ result.label }}</h3>
          <span v-if="result.amount" class="money text-[20px] font-700 tabular-nums" :class="result.tone">{{ result.amount }}</span>
        </div>
        <dl class="mt-3 flex flex-col gap-2 text-[14px]">
          <div class="flex justify-between gap-3">
            <dt class="text-ink-2">{{ $t('app.expenses.detailPaid') }}</dt>
            <dd class="money tabular-nums">{{ rp(b.paid) }}</dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="text-ink-2">{{ $t('app.expenses.detailShare') }}</dt>
            <dd class="money tabular-nums">{{ rp(Math.round(b.share)) }}</dd>
          </div>
          <div v-if="b.sent" class="flex justify-between gap-3">
            <dt class="text-ink-2">{{ $t('app.expenses.detailSent') }}</dt>
            <dd class="money tabular-nums">{{ rp(b.sent) }}</dd>
          </div>
          <div v-if="b.received" class="flex justify-between gap-3">
            <dt class="text-ink-2">{{ $t('app.expenses.detailReceived') }}</dt>
            <dd class="money tabular-nums">{{ rp(b.received) }}</dd>
          </div>
        </dl>
        <p class="text-[12.5px] text-muted leading-[1.5] mt-3 pt-3 border-t border-sand-line">{{ result.why }}</p>
      </section>

      <!-- what to do about it -->
      <ul v-if="myTransfers.length" class="flex flex-col gap-2" :aria-label="$t('app.expenses.settleTitle')">
        <li v-for="x in myTransfers" :key="x.key" class="flex items-center gap-3 rounded-field bg-teal-100/60 px-3 py-2">
          <i :class="x.icon" class="text-[16px] text-teal-700 shrink-0" aria-hidden="true" />
          <span class="flex-1 min-w-0 text-[14px] font-600 truncate">{{ x.text }}</span>
          <span class="money tabular-nums text-[14px] font-600 shrink-0">{{ rp(x.amount) }}</span>
        </li>
      </ul>

      <p v-if="b.pending" class="flex items-start gap-2 text-[13px] text-ink-2 rounded-field bg-warn-bg px-3 py-2">
        <i class="i-lucide-split text-[15px] text-warn-fg shrink-0 mt-[2px]" aria-hidden="true" />
        {{ $t('app.expenses.detailPending', { n: b.pending }, b.pending) }}
      </p>

      <!-- the expenses behind "Tanggungan" -->
      <section aria-labelledby="pd-owes">
        <div class="flex items-baseline justify-between gap-3">
          <h3 id="pd-owes" class="text-[14px] font-700">{{ $t('app.expenses.detailShareList') }}</h3>
          <span class="money tabular-nums text-[13px] text-muted">{{ $t('app.expenses.count', { n: owes.length }, owes.length) }}</span>
        </div>
        <ul v-if="owes.length" class="mt-1">
          <li v-for="x in owes" :key="'o' + x.id" class="flex items-center gap-3 py-2 border-b border-sand-line last:border-0">
            <i :class="iconFor(lineById[x.id]?.cat || '')" class="text-[16px] text-muted shrink-0" aria-hidden="true" />
            <div class="flex-1 min-w-0">
              <div class="text-[14px] font-600 truncate">{{ lineById[x.id]?.title }}</div>
              <div class="text-[12px] text-muted truncate mt-1">{{ dayOf(x.id) }} · {{ paidByText(x.payers) }}</div>
            </div>
            <div class="flex flex-col items-end shrink-0">
              <span class="money tabular-nums text-[14px] font-600">{{ rp(Math.round(x.amount)) }}</span>
              <span v-if="x.sharers > 1" class="money tabular-nums text-[12px] text-muted mt-1">{{ $t('app.expenses.detailOf', { amount: shortRp(x.total) }) }}</span>
            </div>
          </li>
        </ul>
        <p v-else class="text-[13px] text-muted mt-2">{{ $t('app.expenses.detailNone') }}</p>
      </section>

      <!-- the expenses behind "Sudah bayar" -->
      <section aria-labelledby="pd-paid">
        <div class="flex items-baseline justify-between gap-3">
          <h3 id="pd-paid" class="text-[14px] font-700">{{ $t('app.expenses.detailPaidList') }}</h3>
          <span class="money tabular-nums text-[13px] text-muted">{{ $t('app.expenses.count', { n: paidFor.length }, paidFor.length) }}</span>
        </div>
        <ul v-if="paidFor.length" class="mt-1">
          <li v-for="x in paidFor" :key="'p' + x.id" class="flex items-center gap-3 py-2 border-b border-sand-line last:border-0">
            <i :class="iconFor(lineById[x.id]?.cat || '')" class="text-[16px] text-muted shrink-0" aria-hidden="true" />
            <div class="flex-1 min-w-0">
              <div class="text-[14px] font-600 truncate">{{ lineById[x.id]?.title }}</div>
              <div class="text-[12px] text-muted truncate mt-1">{{ dayOf(x.id) }} · {{ forText(x.sharers, x.custom) }}</div>
            </div>
            <div class="flex flex-col items-end shrink-0">
              <span class="money tabular-nums text-[14px] font-600">{{ rp(x.amount) }}</span>
              <span v-if="x.amount !== x.total" class="money tabular-nums text-[12px] text-muted mt-1">{{ $t('app.expenses.detailOf', { amount: shortRp(x.total) }) }}</span>
            </div>
          </li>
        </ul>
        <p v-else class="text-[13px] text-muted mt-2">{{ $t('app.expenses.detailNonePaid') }}</p>
      </section>
    </div>
  </CoreDialog>
</template>
