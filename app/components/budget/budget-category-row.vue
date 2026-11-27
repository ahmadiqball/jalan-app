<script setup lang="ts">
import type { CategoryRow } from '~/utils/derive'
import { catSlug } from '~/utils/categories'

const props = defineProps<{ row: CategoryRow; tripId: string; locked: boolean; template?: boolean }>()
const trips = useTripsStore()
const ui = useUiStore()
const { flash } = useToast()
const { t } = useI18n()

// only a category with expenses opens, and a route template has none
const expandable = computed(() => !props.template && props.row.lines.length > 0)
const open = computed(() => expandable.value && ui.openCat === props.row.name)
const linesId = computed(() => catSlug(props.row.name) + '-lines')
function toggle() {
  if (!expandable.value) return
  ui.openCat = open.value ? null : props.row.name
}
function onAlloc(v: number) {
  trips.setAlloc(props.tripId, props.row.name, v)
}
function pickIcon(icon: string) {
  trips.setCatIcon(props.tripId, props.row.name, icon)
}
function remove() {
  trips.deleteCategory(props.tripId, props.row.name)
  flash(t('app.budget.catDeleted', { cat: props.row.label }))
}
</script>

<template>
  <div :id="catSlug(row.name)" class="border-b border-sand-line last:border-b-0 scroll-mt-[160px]">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
      <span class="w-2 h-2 rounded-full shrink-0" :style="{ background: row.segColor }" aria-hidden="true" />
      <BudgetIconPicker :icon="row.icon" :label="$t('app.budget.changeIcon', { cat: row.label })" :disabled="locked" @select="pickIcon" />

      <!-- name + spent: a button when there are expenses to show -->
      <component
        :is="expandable ? 'button' : 'div'"
        :type="expandable ? 'button' : undefined"
        class="flex-1 min-w-0 min-h-11 flex items-center gap-3 text-left rounded-[8px] outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        :class="expandable ? 'cursor-pointer group/row' : ''"
        :aria-expanded="expandable ? open : undefined"
        :aria-controls="expandable ? linesId : undefined"
        @click="toggle"
      >
        <span class="flex-1 min-w-0 flex items-center gap-1">
          <span class="text-[14px] font-600 break-words sm:truncate">{{ row.label }}</span>
          <i
            v-if="expandable"
            class="i-lucide-chevron-down text-[16px] text-muted shrink-0 transition-transform duration-200 motion-reduce:transition-none group-hover/row:text-ink-2"
            :class="open ? 'rotate-180' : ''"
            aria-hidden="true"
          />
        </span>
        <span v-if="!template" class="money text-[14px] text-right shrink-0 sm:w-[120px]" :style="{ color: row.spentFg }">
          <span class="sm:hidden text-[12px] text-muted mr-1">{{ $t('app.budget.spent') }}</span>{{ row.spentRp }}
        </span>
      </component>

      <!-- controls: own line on mobile (allocation + delete, the bar full width
           under them so narrow phones never overflow), inline on desktop -->
      <div class="flex flex-wrap sm:flex-nowrap items-center justify-end gap-x-3 gap-y-2 basis-full sm:basis-auto">
        <div class="flex-1 sm:flex-none sm:w-[132px] min-w-0 flex items-center justify-end gap-2">
          <span class="sm:hidden text-[12px] text-muted">{{ $t('app.budget.alloc') }}</span>
          <span v-if="locked" class="money text-[14px] text-ink-2">{{ row.allocRp }}</span>
          <CoreMoneyInput
            v-else
            :model-value="row.alloc"
            :aria-label="$t('app.budget.allocFor', { cat: row.label })"
            input-class="w-[120px] text-right money text-[14px] bg-white border border-sand-line2 rounded-[8px] px-3 py-2 outline-none focus:border-teal-600"
            @update:model-value="onAlloc"
          />
        </div>

        <div v-if="!template" class="order-last basis-full sm:order-none sm:basis-auto sm:w-[96px] shrink-0">
          <CoreBar :pct="row.pct" :color="row.barColor" :height="8" />
          <div v-if="row.over" class="flex items-center gap-1 mt-1 text-[12px] font-600 text-warn-fg money">
            <i class="i-lucide-alert-triangle text-[12px]" aria-hidden="true" /> {{ $t('app.budget.over', { amount: row.exceedShort }) }}
          </div>
        </div>

        <div class="w-9 shrink-0 flex justify-end">
          <button
            v-if="row.canDelete"
            type="button"
            class="w-11 h-11 -m-1 flex items-center justify-center group/del outline-none"
            :aria-label="$t('app.budget.deleteCat', { cat: row.label })"
            @click="remove"
          >
            <span class="w-9 h-9 rounded-full border border-sand-line flex items-center justify-center text-muted transition-colors group-hover/del:text-warn-fg group-hover/del:border-warn-fg group-focus-visible/del:ring-2 group-focus-visible/del:ring-teal-600">
              <i class="i-lucide-trash-2 text-[16px]" aria-hidden="true" />
            </span>
          </button>
        </div>
      </div>
    </div>

    <ul v-if="open" :id="linesId" class="pb-3">
      <li v-for="(l, i) in row.lines" :key="i" class="flex items-center justify-between gap-3 pl-[52px] sm:pl-[60px] py-1">
        <span class="flex items-center gap-2 min-w-0 flex-1 text-[13px] text-ink-2">
          <i :class="l.derived ? 'i-lucide-map-pin' : 'i-lucide-receipt'" class="text-[14px] text-muted shrink-0" :title="l.derived ? $t('app.budget.fromActivity') : $t('app.budget.manual')" aria-hidden="true" />
          <span class="truncate">{{ l.title }}<span class="sr-only"> · {{ l.derived ? $t('app.budget.fromActivity') : $t('app.budget.manual') }}</span></span>
        </span>
        <span class="money text-[13px] shrink-0">{{ l.amountRp }}</span>
      </li>
    </ul>
  </div>
</template>
