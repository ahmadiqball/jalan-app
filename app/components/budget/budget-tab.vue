<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { rp, shortRp } from '~/utils/format'
import { catSlug } from '~/utils/categories'

const props = withDefaults(defineProps<{ trip: Trip; template?: boolean }>(), { template: false })
const trips = useTripsStore()
const ui = useUiStore()
const route = useRoute()
const { flash } = useToast()
const { t } = useI18n()
const { budget, categories, donut, loose } = useDerived(() => props.trip)

// deep-link: /trip/:id/budget?cat=<name> opens + scrolls to that category
onMounted(() => {
  const cat = route.query.cat as string | undefined
  if (!cat) return
  ui.openCat = cat
  nextTick(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById(catSlug(cat))?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
  })
})

const locked = computed(() => budget.value.locked)

/* ---- version name: a blank name is not saved; the field falls back to the stored one ---- */
const activeName = computed(() => budget.value.activeB.name)
function renameVersion(e: Event) {
  const el = e.target as HTMLInputElement
  const v = el.value.trim()
  if (!v) { el.value = activeName.value; return }
  trips.patchTrip(props.trip.id, (tr) => {
    const b = tr.budgets.find((x) => x.id === tr.activeBudget) || tr.budgets[0]
    if (b) b.name = v
    return tr
  })
}

/* ---- versions ---- */
const { canAddBudgetVersion, promptUpgrade } = useSubscription()
function newVersion() {
  if (!canAddBudgetVersion(props.trip)) return promptUpgrade(t('app.budget.upgrade'))
  trips.addBudgetVersion(props.trip.id)
  flash(t('app.budget.versionCreated'))
}
function versionTotal(b: Trip['budgets'][number]) {
  return Object.values(b.alloc).reduce((n, v) => n + v, 0)
}
const versionOptions = computed(() =>
  props.trip.budgets.map((b) => ({ value: b.id, label: `${b.name} · ${shortRp(versionTotal(b))}` })),
)

/* ---- new category ---- */
const newCatName = ref('')
const newCatAmount = ref(0)
const newCatIcon = ref('i-lucide-ellipsis')
const newCatError = ref('')
const newCatInput = ref<HTMLInputElement | null>(null)
watch(newCatName, () => { newCatError.value = '' })
function addCategory() {
  const name = newCatName.value.trim()
  const res = trips.addCategory(props.trip.id, name, newCatAmount.value, newCatIcon.value)
  if (res !== 'ok') {
    newCatError.value = res === 'empty' ? t('app.budget.errEmpty') : t('app.budget.errExists', { cat: name })
    newCatInput.value?.focus()
    return
  }
  flash(t('app.budget.catAdded', { cat: name }))
  newCatName.value = ''
  newCatAmount.value = 0
  newCatIcon.value = 'i-lucide-ellipsis'
}

// the legend lists only categories that have spending, like the donut
const legend = computed(() => categories.value.filter((c) => c.spent > 0))
</script>

<template>
  <div class="flex flex-col gap-5">
    <!-- version bar -->
    <div v-if="!template" class="flex items-center gap-3 flex-wrap">
      <span id="budget-versions" class="text-[14px] text-ink-2 shrink-0">{{ $t('app.budget.versions') }}</span>
      <!-- mobile: dropdown + compact add (just the name while locked) -->
      <div class="flex sm:hidden items-center gap-2 w-full">
        <div class="flex-1 min-w-0">
          <div v-if="locked" class="field money !bg-paper text-ink-2">{{ versionOptions.find((o) => o.value === trip.activeBudget)?.label }}</div>
          <CoreSelect v-else :model-value="trip.activeBudget" :options="versionOptions" @update:model-value="trips.setActiveBudget(trip.id, $event)" />
        </div>
        <CoreButton v-if="!locked" variant="ghost" class="!w-11 !h-11 !p-0 shrink-0" :aria-label="$t('app.budget.newVersionAria')" @click="newVersion">
          <i class="i-lucide-plus text-[16px]" aria-hidden="true" />
        </CoreButton>
      </div>
      <!-- desktop: one button per version -->
      <div class="hidden sm:flex items-center gap-2 flex-wrap" role="group" aria-labelledby="budget-versions">
        <button
          v-for="b in trip.budgets"
          :key="b.id"
          type="button"
          class="rounded-field min-h-11 px-4 py-2 text-left transition-colors"
          :class="[
            b.id === trip.activeBudget ? 'bg-teal-600 text-white' : 'bg-white border border-sand-line',
            b.id !== trip.activeBudget && !locked ? 'hover:bg-sand-100' : '',
            locked && b.id !== trip.activeBudget ? 'opacity-55 cursor-not-allowed' : '',
          ]"
          :aria-pressed="b.id === trip.activeBudget"
          :disabled="locked && b.id !== trip.activeBudget"
          @click="trips.setActiveBudget(trip.id, b.id)"
        >
          <span class="flex items-center gap-3">
            <span class="text-[14px] font-600">{{ b.name }}</span>
            <span class="money text-[12px]" :class="b.id === trip.activeBudget ? 'text-teal-100' : 'text-muted'">{{ shortRp(versionTotal(b)) }}</span>
          </span>
        </button>
        <CoreButton v-if="!locked" variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="newVersion">
          <i class="i-lucide-plus text-[16px]" aria-hidden="true" /> {{ $t('app.budget.newVersion') }}
        </CoreButton>
      </div>
    </div>

    <!-- locked notice -->
    <div v-if="locked" class="bg-sand-100 rounded-card px-4 py-3 text-[14px] text-ink-2 flex items-start gap-2" role="note">
      <i class="i-lucide-lock text-warn-fg2 text-[16px] mt-[2px] shrink-0" aria-hidden="true" />
      <span>{{ $t('app.budget.locked') }}</span>
    </div>

    <!-- summary -->
    <div v-if="template" class="card p-5 flex items-center justify-between gap-4 flex-wrap">
      <div class="flex items-center gap-3">
        <input
          :value="activeName"
          :aria-label="$t('app.budget.versionName')"
          class="font-display text-[20px] font-600 bg-white border border-sand-line2 rounded-[8px] px-3 py-1 outline-none focus:border-teal-600"
          @change="renameVersion"
        >
        <span class="rounded-pill px-[10px] py-1 text-[12px] font-600 bg-teal-100 text-teal-700">{{ $t('app.budget.routeBudget') }}</span>
      </div>
      <div class="money text-[22px] font-600">{{ rp(budget.allocTotal) }} <span class="text-muted text-[13px] font-400">{{ $t('app.budget.totalPlan') }}</span></div>
    </div>
    <div v-else class="card p-5 flex items-center gap-[14px] min-[360px]:gap-5 sm:gap-6 flex-wrap">
      <div
        class="w-[76px] h-[76px] min-[360px]:w-[92px] min-[360px]:h-[92px] sm:w-[112px] sm:h-[112px] rounded-full shrink-0 flex items-center justify-center"
        :style="{ background: `conic-gradient(${donut})` }"
        aria-hidden="true"
      >
        <div class="w-[56px] h-[56px] min-[360px]:w-[64px] min-[360px]:h-[64px] sm:w-[76px] sm:h-[76px] rounded-full bg-white flex flex-col items-center justify-center">
          <span class="money text-[16px] sm:text-[18px] font-600">{{ shortRp(budget.spent) }}</span>
          <span class="text-[11px] text-muted">{{ $t('app.budget.spentShort') }}</span>
        </div>
      </div>
      <div class="flex-1 min-w-0 sm:min-w-[260px]">
        <div class="flex items-center gap-2 flex-wrap">
          <input
            v-if="!locked"
            :value="activeName"
            :aria-label="$t('app.budget.versionName')"
            class="font-display text-[18px] sm:text-[20px] font-600 bg-white border border-sand-line2 rounded-[8px] px-3 py-1 outline-none focus:border-teal-600 min-w-0 w-full max-w-[240px]"
            @change="renameVersion"
          >
          <template v-else>
            <span class="font-display text-[18px] sm:text-[20px] font-600">{{ activeName }}</span>
            <span class="rounded-pill px-[10px] py-1 text-[12px] font-600 shrink-0 bg-sand-100 text-warn-fg2">{{ $t('app.budget.lockedPill') }}</span>
          </template>
        </div>
        <div class="mt-2 font-600 flex items-baseline flex-wrap gap-x-2">
          <span class="money text-[22px] sm:text-[24px]">{{ rp(budget.spent) }}</span>
          <span class="money text-muted text-[14px] sm:text-[16px] font-400">/ {{ rp(budget.allocTotal) }}</span>
        </div>
        <ul v-if="legend.length" class="flex flex-wrap gap-x-4 gap-y-1 mt-2">
          <li v-for="c in legend" :key="c.name" class="inline-flex items-center gap-2 text-[12px] text-ink-2">
            <span class="w-2 h-2 rounded-full" :style="{ background: c.segColor }" aria-hidden="true" />
            {{ c.label }} <span class="text-muted money">{{ c.sharePct }}%</span>
          </li>
        </ul>
      </div>
    </div>

    <!-- category table -->
    <div class="card px-5 py-4">
      <div class="hidden sm:flex items-center gap-3 pb-2 border-b border-sand-line text-[13px] text-muted">
        <!-- dot + icon column -->
        <span class="w-14 shrink-0" aria-hidden="true" />
        <span class="flex-1">{{ $t('app.budget.cat') }}</span>
        <span v-if="!template" class="w-[120px] text-right">{{ $t('app.budget.spent') }}</span>
        <span class="w-[132px] text-right">{{ $t('app.budget.alloc') }}</span>
        <span v-if="!template" class="w-[96px]">{{ $t('app.budget.progress') }}</span>
        <span class="w-9" aria-hidden="true" />
      </div>
      <BudgetCategoryRow v-for="c in categories" :key="c.name" :row="c" :trip-id="trip.id" :locked="locked" :template="template" />

      <div v-if="!locked" class="mt-3">
        <div class="flex flex-wrap items-center gap-3 bg-paper rounded-field px-3 py-2">
          <BudgetIconPicker :icon="newCatIcon" :label="$t('app.budget.newIcon')" @select="newCatIcon = $event" />
          <input
            ref="newCatInput"
            v-model="newCatName"
            :placeholder="$t('app.budget.newCatPh')"
            :aria-label="$t('app.budget.newCatName')"
            :aria-invalid="!!newCatError || undefined"
            :aria-describedby="newCatError ? 'new-cat-error' : undefined"
            class="flex-1 min-w-[140px] min-h-11 bg-transparent outline-none text-[14px]"
            @keydown.enter="addCategory"
          >
          <CoreMoneyInput
            :model-value="newCatAmount"
            :aria-label="$t('app.budget.newCatAlloc')"
            input-class="w-[120px] text-right money text-[14px] bg-white border border-sand-line2 rounded-[8px] px-3 py-2 outline-none focus:border-teal-600"
            @update:model-value="newCatAmount = $event"
            @keydown.enter="addCategory"
          />
          <CoreButton variant="teal" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="addCategory">{{ $t('app.budget.add') }}</CoreButton>
        </div>
        <p v-if="newCatError" id="new-cat-error" class="text-[13px] text-warn-fg mt-2" role="alert">{{ newCatError }}</p>
      </div>
    </div>

    <!-- loose lines warning -->
    <div v-if="!template && loose.length" class="bg-sand-100 rounded-card px-4 py-3 text-[14px] text-warn-fg2" role="note">
      {{ $t('app.budget.loose', { cats: loose.join(', ') }) }}
    </div>

    <BudgetCompareMatrix v-if="!template && trip.budgets.length > 1" :trip="trip" />
  </div>
</template>
