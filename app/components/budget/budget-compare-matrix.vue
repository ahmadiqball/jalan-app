<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { rp, shortRp } from '~/utils/format'
import { catColors, expenseLines } from '~/utils/derive'
import { catLabel } from '~/utils/categories'

const props = defineProps<{ trip: Trip }>()
const { t } = useI18n()

// Only compare the versions the user picks — otherwise 5+ versions overflow the
// table. Default: the active version plus up to two others; active stays on.
function defaults() {
  const ids = [props.trip.activeBudget]
  for (const b of props.trip.budgets) {
    if (b.id !== props.trip.activeBudget && ids.length < 3) ids.push(b.id)
  }
  return new Set(ids)
}
const shown = ref(defaults())
// a new or newly picked active version always joins the table
watch(() => props.trip.activeBudget, (id) => {
  if (!shown.value.has(id)) shown.value = new Set([...shown.value, id])
})
function toggle(id: string) {
  if (id === props.trip.activeBudget) return // active is always shown
  const next = new Set(shown.value)
  next.has(id) ? next.delete(id) : next.add(id)
  shown.value = next
}
const columns = computed(() => props.trip.budgets.filter((b) => shown.value.has(b.id)))

const spentByCat = computed(() => {
  const m: Record<string, number> = {}
  for (const l of expenseLines(props.trip)) m[l.cat] = (m[l.cat] || 0) + l.amount
  return m
})
// every category in any version, plus spending in a category no version has,
// so the rows always add up to the "Terpakai" total
const cats = computed(() => {
  const set = new Set<string>()
  props.trip.budgets.forEach((b) => Object.keys(b.alloc).forEach((c) => set.add(c)))
  Object.keys(spentByCat.value).forEach((c) => set.add(c))
  return [...set]
})
const inAnyVersion = (c: string) => props.trip.budgets.some((b) => c in b.alloc)
const colors = computed(() => catColors(props.trip))
const versionTotal = (b: Trip['budgets'][number]) => Object.values(b.alloc).reduce((n, v) => n + v, 0)
const spentTotal = computed(() => Object.values(spentByCat.value).reduce((n, v) => n + v, 0))
const isOver = (c: string, b: Trip['budgets'][number]) => (spentByCat.value[c] || 0) > (b.alloc[c] || 0)
function footNote(b: Trip['budgets'][number]) {
  const diff = versionTotal(b) - spentTotal.value
  return diff >= 0 ? t('app.budget.left', { amount: shortRp(diff) }) : t('app.budget.overBy', { amount: shortRp(-diff) })
}
</script>

<template>
  <section class="card p-5" aria-labelledby="compare-title">
    <h2 id="compare-title" class="font-display text-[20px] font-600">{{ $t('app.budget.compareTitle') }}</h2>

    <!-- version picker: choose which versions sit in the table -->
    <div class="flex items-center gap-2 flex-wrap mt-3" role="group" :aria-label="$t('app.budget.compare')">
      <span class="text-[14px] text-muted mr-1" aria-hidden="true">{{ $t('app.budget.compare') }}</span>
      <button
        v-for="b in trip.budgets"
        :key="b.id"
        type="button"
        class="rounded-pill min-h-10 px-3 py-2 text-[14px] font-600 border transition-colors inline-flex items-center gap-1"
        :class="shown.has(b.id)
          ? 'border-teal-600 bg-teal-100 text-teal-700'
          : 'border-sand-line text-ink-2 hover:border-teal-600'"
        :aria-pressed="shown.has(b.id)"
        :aria-disabled="b.id === trip.activeBudget || undefined"
        :title="b.id === trip.activeBudget ? $t('app.budget.activeAlways') : undefined"
        @click="toggle(b.id)"
      >
        {{ b.name }}
        <i v-if="b.id === trip.activeBudget" class="i-lucide-pin text-[12px]" aria-hidden="true" />
      </button>
    </div>

    <div class="overflow-x-auto mt-4">
      <table class="w-full border-collapse text-[14px]">
        <thead>
          <tr class="text-[14px] text-muted">
            <th scope="col" class="text-left font-400 pb-2">{{ $t('app.budget.cat') }}</th>
            <th scope="col" class="text-right font-400 pb-2 px-4">{{ $t('app.budget.spent') }}</th>
            <th v-for="b in columns" :key="b.id" scope="col" class="text-right font-400 pb-2 pl-4 whitespace-nowrap">
              <div class="font-600" :class="b.id === trip.activeBudget ? 'text-teal-700' : 'text-ink-2'">{{ b.name }}</div>
              <div v-if="b.id === trip.activeBudget" class="text-[12px]">{{ $t('app.budget.active') }}</div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in cats" :key="c" class="border-t border-sand-line">
            <th scope="row" class="py-2 text-left font-400">
              <span class="inline-flex items-center gap-2">
                <span class="w-2 h-2 rounded-full shrink-0" :style="{ background: colors[c] }" aria-hidden="true" />
                {{ catLabel(c) }}
                <span v-if="!inAnyVersion(c)" class="text-[12px] text-warn-fg2">· {{ $t('app.budget.notInVersion') }}</span>
              </span>
            </th>
            <td class="py-2 text-right money px-4 text-ink-2">{{ spentByCat[c] ? rp(spentByCat[c]!) : '–' }}</td>
            <td
              v-for="b in columns"
              :key="b.id"
              class="py-2 text-right money pl-4"
              :class="isOver(c, b) ? 'bg-warn-bg text-warn-fg' : ''"
            >
              {{ b.alloc[c] ? rp(b.alloc[c]!) : '–' }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="border-t border-sand-line2">
            <th scope="row" class="py-3 text-left font-600">{{ $t('app.budget.total') }}</th>
            <td class="py-3 text-right money px-4 font-600">{{ spentTotal ? rp(spentTotal) : '–' }}</td>
            <td v-for="b in columns" :key="b.id" class="py-3 text-right pl-4">
              <div class="money font-600">{{ rp(versionTotal(b)) }}</div>
              <div class="text-[12px] money" :class="versionTotal(b) < spentTotal ? 'text-warn-fg' : 'text-muted'">{{ footNote(b) }}</div>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>
