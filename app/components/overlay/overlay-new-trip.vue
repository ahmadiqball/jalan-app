<script setup lang="ts">
import { rangeLabel, rp } from '~/utils/format'
import { coverForMat } from '~/utils/categories'

const ui = useUiStore()
const trips = useTripsStore()
const session = useSessionStore()
const { flash } = useToast()
const { t } = useI18n()

const MAX_DAYS = 60

const name = ref('')
const nameError = ref(false)
const nameInput = ref<HTMLInputElement | null>(null)
const place = ref('')
const placeId = ref<string | undefined>(undefined)
const mat = ref('pantai')
const cover = ref(coverForMat('pantai'))
const startIso = ref('')
const len = ref(4)
const budgetCap = ref(0)
const { requireTripSlot } = useSubscription()

watch(
  () => ui.showNewTrip,
  (o) => {
    if (o && !requireTripSlot()) { ui.showNewTrip = false; return }
    if (o) {
      name.value = ''; nameError.value = false; place.value = ''; placeId.value = undefined
      mat.value = 'pantai'; cover.value = coverForMat('pantai')
      startIso.value = ''; len.value = 4; budgetCap.value = 0
    }
  },
)
watch(name, (v) => { if (v.trim()) nameError.value = false })

const open = computed({ get: () => ui.showNewTrip, set: (v: boolean) => (ui.showNewTrip = v) })
// the day count always stays a whole number between 1 and MAX_DAYS
const days = computed(() => Math.min(MAX_DAYS, Math.max(1, Math.round(Number(len.value) || 1))))
const dateLabel = computed(() => (startIso.value ? rangeLabel(startIso.value, days.value) : t('app.card.notSet')))
const perDayHint = computed(() => (budgetCap.value ? rp(Math.round(budgetCap.value / days.value)) : ''))

function create() {
  if (!name.value.trim()) {
    nameError.value = true
    nameInput.value?.focus()
    return
  }
  const id = trips.createTrip({
    name: name.value.trim(),
    place: place.value.trim(),
    placeId: placeId.value,
    mat: mat.value,
    cover: cover.value,
    startIso: startIso.value,
    len: days.value,
    plan: budgetCap.value || undefined,
    dates: startIso.value ? rangeLabel(startIso.value, days.value) : '',
    owner: { name: session.name, email: session.email },
  })
  ui.showNewTrip = false
  flash(t('app.newTrip.created'))
  navigateTo(`/trip/${id}/days`)
}
</script>

<template>
  <CoreDialog v-model:open="open" side="center" :width="560" :title="$t('app.newTrip.title')">
    <div class="flex flex-col gap-4">
      <label class="flex flex-col gap-2">
        <span class="text-[13px] font-600 text-ink-2">{{ $t('app.newTrip.name') }}</span>
        <input
          ref="nameInput"
          v-model="name"
          class="field"
          :class="nameError && '!border-warn-fg'"
          :placeholder="$t('app.newTrip.namePh')"
          :aria-invalid="nameError || undefined"
          :aria-describedby="nameError ? 'new-trip-name-error' : undefined"
        >
        <span v-if="nameError" id="new-trip-name-error" class="text-[13px] text-warn-fg" role="alert">{{ $t('app.newTrip.nameError') }}</span>
      </label>
      <div class="flex flex-col gap-2">
        <span class="text-[13px] font-600 text-ink-2">{{ $t('app.newTrip.place') }}</span>
        <CorePlaceInput
          :model-value="place"
          :place-id="placeId"
          :placeholder="$t('app.newTrip.placePh')"
          @update:model-value="place = $event"
          @update:place-id="placeId = $event"
        />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <label class="flex flex-col gap-2"><span class="text-[13px] font-600 text-ink-2">{{ $t('app.newTrip.start') }}</span><CoreDatePicker v-model="startIso" /></label>
        <label class="flex flex-col gap-2">
          <span class="text-[13px] font-600 text-ink-2">{{ $t('app.newTrip.length') }}</span>
          <input v-model.number="len" type="number" min="1" :max="MAX_DAYS" step="1" inputmode="numeric" class="field money" @blur="len = days">
        </label>
      </div>
      <div class="text-[13px] text-ink-2 -mt-1">{{ $t('app.newTrip.range') }}: <span class="money font-600">{{ dateLabel }}</span></div>

      <label class="flex flex-col gap-2">
        <span class="text-[13px] font-600 text-ink-2">{{ $t('app.newTrip.budget') }}</span>
        <CoreMoneyInput :model-value="budgetCap" @update:model-value="budgetCap = $event" />
        <span v-if="perDayHint" class="text-[13px] text-muted money">{{ $t('app.newTrip.perDay', { amount: perDayHint }) }}</span>
      </label>

      <CoreCategoryPicker v-model:mat="mat" v-model:cover="cover" />
    </div>

    <template #footer>
      <div class="flex justify-end gap-3">
        <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="ui.showNewTrip = false">{{ $t('app.newTrip.cancel') }}</CoreButton>
        <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" @click="create">{{ $t('app.newTrip.create') }}</CoreButton>
      </div>
    </template>
  </CoreDialog>
</template>
