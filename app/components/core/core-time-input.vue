<script setup lang="ts">
/**
 * Custom 24h time picker: two dropdowns (hour / minute) instead of the
 * browser-native <input type=time>, so it looks the same everywhere and stays
 * 24h. Stores/emits "HH.MM" (dot separator) to match the domain model; empty
 * string means "no time set" (hour = "--").
 */
const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [string] }>()

const NONE = '--'
const hour = computed(() => (props.modelValue ? props.modelValue.split('.')[0]!.padStart(2, '0') : NONE))
const minute = computed(() => (props.modelValue ? (props.modelValue.split('.')[1] || '00').padStart(2, '0') : '00'))

const hourOptions = computed(() => [
  { value: NONE, label: '—' },
  ...Array.from({ length: 24 }, (_, i) => {
    const v = String(i).padStart(2, '0')
    return { value: v, label: v }
  }),
])
const minuteOptions = computed(() => {
  const steps = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))
  if (!steps.includes(minute.value)) steps.push(minute.value)
  return steps.sort().map((v) => ({ value: v, label: v }))
})

function setHour(h: string) {
  emit('update:modelValue', h === NONE ? '' : h + '.' + minute.value)
}
function setMinute(m: string) {
  emit('update:modelValue', (hour.value === NONE ? '00' : hour.value) + '.' + m)
}

/* phones: one field that opens a sheet with an hour column and a minute column,
 * instead of two separate sheets */
const phone = usePhone()
const open = ref(false)
const cols = ref<HTMLElement>()
async function openSheet() {
  open.value = true
  await nextTick()
  cols.value?.querySelectorAll('[aria-selected="true"]').forEach((el) => el.scrollIntoView({ block: 'center' }))
}
function clear() {
  emit('update:modelValue', '')
  open.value = false
}
</script>

<template>
  <template v-if="phone">
    <button
      type="button"
      class="w-full inline-flex items-center justify-between gap-2 bg-white border border-sand-line2 rounded-[11px] px-[13px] py-[11px] text-[14px] text-ink outline-none focus-visible:border-teal-600"
      :class="open ? 'border-teal-600' : ''"
      aria-haspopup="dialog"
      @click="openSheet"
    >
      <span class="money" :class="modelValue ? '' : 'text-muted'">{{ modelValue || 'Pilih jam' }}</span>
      <i class="i-lucide-clock text-[16px] text-muted shrink-0" aria-hidden="true" />
    </button>
    <CoreDialog v-model:open="open" side="center" top title="Jam">
      <div ref="cols" class="grid grid-cols-2 gap-3">
        <div>
          <div class="text-[12px] font-700 text-muted uppercase tracking-[.06em] mb-2 px-1">Jam</div>
          <div role="listbox" aria-label="Jam" class="time-col">
            <CoreSheetItem v-for="o in hourOptions.slice(1)" :key="o.value" role="option" :active="o.value === hour" @click="setHour(o.value)"><span class="money">{{ o.label }}</span></CoreSheetItem>
          </div>
        </div>
        <div>
          <div class="text-[12px] font-700 text-muted uppercase tracking-[.06em] mb-2 px-1">Menit</div>
          <div role="listbox" aria-label="Menit" class="time-col">
            <CoreSheetItem v-for="o in minuteOptions" :key="o.value" role="option" :active="hour !== NONE && o.value === minute" @click="setMinute(o.value)"><span class="money">{{ o.label }}</span></CoreSheetItem>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="flex gap-2">
          <CoreButton v-if="modelValue" variant="ghost" class="flex-1" @click="clear">Tanpa jam</CoreButton>
          <CoreButton variant="primary" class="flex-1" @click="open = false">Selesai</CoreButton>
        </div>
      </template>
    </CoreDialog>
  </template>
  <div v-else class="flex items-center gap-2">
    <div class="flex-1"><CoreSelect :model-value="hour" :options="hourOptions" @update:model-value="setHour" /></div>
    <span class="text-muted font-600">:</span>
    <div class="flex-1"><CoreSelect :model-value="minute" :options="minuteOptions" @update:model-value="setMinute" /></div>
  </div>
</template>

<style scoped>
.time-col { max-height: min(46dvh, 380px); overflow-y: auto; display: flex; flex-direction: column; gap: 2px; border: 1px solid #EFE9DC; border-radius: 14px; padding: 4px; background: #fff; overscroll-behavior: contain; }
</style>
