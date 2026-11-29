<script setup lang="ts">
import type { ExpenseLine, Trip } from '~/types/domain'
import { rp, shortRp } from '~/utils/format'
import { iconFor } from '~/utils/categories'
import { balances, newSettlement, splitLines, suggestTransfers, type Transfer } from '#shared/utils/split'

/**
 * Pengeluaran > Orang: what each person paid and owes, the fewest transfers
 * that settle everything, and paybacks already made. "Bagi nanti" expenses
 * come first, since the numbers wait on them.
 */
const props = defineProps<{ trip: Trip; meId: string; lines: ExpenseLine[]; pending: ExpenseLine[]; pendingTotal: number }>()
const emit = defineEmits<{ split: [line: ExpenseLine] }>()
const trips = useTripsStore()
const { flash } = useToast()
const { t } = useI18n()
const { memberName, firstName } = useMemberNames(() => props.trip, () => props.meId)

const isGroup = computed(() => props.trip.members.length > 1)
const payersById = computed(() => Object.fromEntries(splitLines(props.trip).map((l) => [l.id, l.payers])))
function paidByText(id: string): string {
  const p = payersById.value[id] || []
  if (!p.length) return ''
  return p.length === 1 ? t('app.expenses.lineBy', { name: firstName(p[0]!.id) }) : t('app.expenses.lineByMany', { n: p.length })
}

// "Rincian": which member's breakdown sheet is open
const detailId = ref<string | null>(null)
// gets-back first, then even, then owes
const bal = computed(() => balances(props.trip).sort((a, b) => b.net - a.net))
const transfers = computed(() => suggestTransfers(bal.value))
const history = computed(() => [...(props.trip.settlements || [])].reverse().filter((s) => memberName(s.from) && memberName(s.to)))
function settle(tr: Transfer) {
  trips.addSettlement(props.trip.id, newSettlement(tr))
  flash(t('app.expenses.settled'))
}
function unsettle(id: string) {
  trips.deleteSettlement(props.trip.id, id)
  flash(t('app.expenses.unsettled'))
}
// a plain-text summary to paste into the group chat
async function copySummary() {
  const rows = transfers.value.map((x) => `${memberName(x.from)} → ${memberName(x.to)}: ${rp(x.amount)}`)
  // say the numbers aren't final while something is still waiting to be split
  const tail = props.pending.length ? ['', t('app.expenses.copyPending', { n: props.pending.length }, props.pending.length)] : []
  const text = [t('app.expenses.copyHead', { trip: props.trip.name }), '', ...(rows.length ? rows : [t('app.expenses.allSettled')]), ...tail].join('\n')
  try {
    await navigator.clipboard.writeText(text)
    flash(t('app.expenses.copied'))
  } catch {
    flash(t('app.expenses.copyFailed'))
  }
}
</script>

<template>
  <p v-if="!isGroup" class="card p-5 text-[14px] text-muted leading-[1.5]">{{ $t('app.expenses.soloNote') }}</p>
  <template v-else>
    <!-- "bagi nanti" expenses: listed first, because the numbers below wait on them -->
    <section v-if="pending.length" class="card border-warn-fg/40 bg-warn-bg px-4 md:px-5 py-4" aria-labelledby="pend-h">
      <div class="flex items-start gap-3">
        <i class="i-lucide-split text-warn-fg text-[18px] shrink-0 mt-[2px]" aria-hidden="true" />
        <div class="min-w-0">
          <h3 id="pend-h" class="text-[15px] font-700 leading-snug">{{ $t('app.expenses.pendingTitle', { n: pending.length }, pending.length) }}</h3>
          <p class="text-[13px] text-ink-2 leading-[1.5] mt-1">{{ $t('app.expenses.pendingBody', { amount: rp(pendingTotal) }) }}</p>
        </div>
      </div>
      <ul class="mt-3 rounded-field bg-white border border-sand-line">
        <li v-for="l in pending" :key="l.id" class="flex items-center gap-3 pl-3 pr-2 py-2 border-b border-sand-line last:border-0">
          <i :class="iconFor(l.cat)" class="text-[16px] text-muted shrink-0" aria-hidden="true" />
          <div class="flex-1 min-w-0">
            <div class="text-[14px] font-600 truncate">{{ l.title }}</div>
            <div class="text-[12px] text-muted truncate mt-1">{{ trip.days[l.dayIdx]?.date }} · <span class="money">{{ rp(l.amount) }}</span> · {{ paidByText(l.id) }}</div>
          </div>
          <button
            type="button"
            class="min-h-10 rounded-pill bg-teal-100 text-teal-700 px-4 text-[13px] font-600 shrink-0 transition-colors hover:bg-teal-deep"
            :aria-label="$t('app.expenses.splitNowAria', { title: l.title })"
            @click="emit('split', l)"
          >
            {{ $t('app.expenses.splitNow') }}
          </button>
        </li>
      </ul>
    </section>

    <section class="card px-4 md:px-5 pt-4 pb-1" :aria-labelledby="'bal-h'">
      <h3 id="bal-h" class="font-display text-[16px] font-600">{{ $t('app.expenses.balTitle') }}</h3>
      <p class="text-[13px] text-muted mt-1">{{ $t('app.expenses.balSub') }}</p>
      <ul class="mt-2">
        <li v-for="b in bal" :key="b.member.id" class="border-b border-sand-line last:border-0">
          <!-- the whole row opens "why this number": what they paid and what they owe -->
          <button
            type="button"
            class="w-full flex items-center gap-3 py-3 -mx-2 px-2 rounded-field text-left transition-colors hover:bg-sand-100 active:bg-sand-100 outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            :aria-label="$t('app.expenses.detailAria', { name: b.member.name })"
            @click="detailId = b.member.id"
          >
          <CoreAvatar :name="b.member.name" :size="36" aria-hidden="true" />
          <div class="flex-1 min-w-0">
            <div class="text-[14px] font-600 truncate">{{ b.member.name }}<span v-if="b.member.id === meId" class="text-muted font-400"> ({{ $t('app.expenses.youTag') }})</span></div>
            <div class="flex flex-wrap gap-x-2 text-[12px] text-muted money mt-1">
              <span>{{ $t('app.expenses.balPaid', { amount: shortRp(b.paid) }) }}</span>
              <span>{{ $t('app.expenses.balShare', { amount: shortRp(Math.round(b.share)) }) }}</span>
            </div>
          </div>
          <div class="flex flex-col items-end shrink-0">
            <span class="text-[12px] font-600" :class="b.net > 0 ? 'text-teal-700' : b.net < 0 ? 'text-warn-fg' : 'text-muted'">
              {{ b.net > 0 ? $t('app.expenses.balBack') : b.net < 0 ? $t('app.expenses.balOwe') : $t('app.expenses.balEven') }}
            </span>
            <span class="money text-[14px] font-600 mt-1" :class="b.net > 0 ? 'text-teal-700' : b.net < 0 ? 'text-warn-fg' : 'text-ink'">{{ b.net ? rp(Math.abs(b.net)) : '–' }}</span>
          </div>
          <i class="i-lucide-chevron-right text-[16px] text-muted shrink-0 -mr-1" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </section>

    <section v-if="lines.length" class="card px-4 md:px-5 py-4" :aria-labelledby="'settle-h'">
      <div class="flex items-center justify-between gap-3">
        <h3 id="settle-h" class="font-display text-[16px] font-600 min-w-0">{{ $t('app.expenses.settleTitle') }}</h3>
        <button
          v-if="transfers.length"
          type="button"
          class="min-h-11 px-3 -mr-2 rounded-pill text-[13px] font-600 text-teal-700 flex items-center gap-1 shrink-0 transition-colors hover:bg-teal-100"
          @click="copySummary"
        >
          <i class="i-lucide-copy text-[15px]" aria-hidden="true" /> {{ $t('app.expenses.copyCta') }}
        </button>
      </div>
      <p v-if="transfers.length" class="text-[13px] text-muted mt-1">{{ pending.length ? $t('app.expenses.settleNotFinal') : $t('app.expenses.settleHint') }}</p>
      <ul v-if="transfers.length" class="mt-2">
        <li v-for="x in transfers" :key="x.from + x.to" class="flex items-center gap-3 py-3 border-b border-sand-line last:border-0">
          <!-- tapping the transfer explains it from the payer's side -->
          <button
            type="button"
            class="flex-1 min-w-0 flex items-center gap-3 -my-1 py-1 -ml-2 pl-2 rounded-field text-left transition-colors hover:bg-sand-100 active:bg-sand-100 outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            :aria-label="$t('app.expenses.detailAria', { name: memberName(x.from) })"
            @click="detailId = x.from"
          >
            <!-- on the narrowest phones the names matter more than the avatars -->
            <span class="hidden min-[360px]:flex items-center shrink-0" aria-hidden="true">
              <CoreAvatar :name="memberName(x.from)" :size="30" />
              <i class="i-lucide-arrow-right text-[14px] text-muted mx-1" />
              <CoreAvatar :name="memberName(x.to)" :size="30" />
            </span>
            <span class="flex-1 min-w-0">
              <span class="block text-[14px] font-600 truncate">{{ firstName(x.from) }} → {{ firstName(x.to) }}</span>
              <span class="flex items-center gap-1 text-[13px] mt-1 whitespace-nowrap">
                <span class="money text-ink-2">{{ rp(x.amount) }}</span>
                <span class="text-muted" aria-hidden="true">·</span>
                <span class="font-600 text-teal-700">{{ $t('app.expenses.detailCta') }}</span>
              </span>
            </span>
          </button>
          <button
            type="button"
            class="min-h-11 rounded-pill bg-teal-100 text-teal-700 px-4 text-[13px] font-600 flex items-center gap-1 shrink-0 transition-colors hover:bg-teal-deep"
            :aria-label="$t('app.expenses.settleAria', { from: memberName(x.from), to: memberName(x.to), amount: rp(x.amount) })"
            @click="settle(x)"
          >
            <i class="i-lucide-check text-[15px]" aria-hidden="true" /> {{ $t('app.expenses.settleCta') }}
          </button>
        </li>
      </ul>
      <!-- nothing to transfer yet, but not "all settled" while something waits to be split -->
      <p v-else-if="pending.length" class="text-[13px] text-ink-2 leading-[1.5] mt-2">{{ $t('app.expenses.settleWait') }}</p>
      <div v-else class="flex items-center gap-3 mt-3">
        <span class="w-9 h-9 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center shrink-0" aria-hidden="true"><i class="i-lucide-check-check text-[18px]" /></span>
        <div>
          <div class="text-[14px] font-600">{{ $t('app.expenses.allSettled') }}</div>
          <div class="text-[13px] text-muted">{{ $t('app.expenses.allSettledSub') }}</div>
        </div>
      </div>

      <template v-if="history.length">
        <h4 class="text-[13px] font-600 text-ink-2 mt-4">{{ $t('app.expenses.historyTitle') }}</h4>
        <ul class="mt-1">
          <li v-for="h in history" :key="h.id" class="flex items-center gap-3 py-2 border-b border-sand-line last:border-0">
            <i class="i-lucide-circle-check text-[16px] text-teal-700 shrink-0" aria-hidden="true" />
            <span class="flex-1 min-w-0 text-[13px] text-ink-2 truncate">{{ firstName(h.from) }} → {{ firstName(h.to) }} · <span class="money">{{ rp(h.amount) }}</span></span>
            <button
              type="button"
              class="min-h-11 px-3 -mr-2 rounded-pill text-[13px] font-600 text-muted shrink-0 transition-colors hover:text-warn-fg hover:bg-warn-bg"
              :aria-label="$t('app.expenses.undoAria', { from: memberName(h.from), to: memberName(h.to) })"
              @click="unsettle(h.id)"
            >
              {{ $t('app.expenses.undo') }}
            </button>
          </li>
        </ul>
      </template>
    </section>
  </template>

  <ExpensesPersonSheet v-model:member-id="detailId" :trip="trip" :me-id="meId" :transfers="transfers" :lines="lines" />
</template>
