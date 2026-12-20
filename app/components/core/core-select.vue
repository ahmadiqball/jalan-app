<script setup lang="ts">
import {
  SelectRoot, SelectTrigger, SelectValue, SelectIcon, SelectPortal,
  SelectContent, SelectViewport, SelectItem, SelectItemText, SelectItemIndicator,
} from 'reka-ui'

// selectedLabel: what the closed trigger shows, when the list label needs its group for context
type Opt = { value: string; label: string; selectedLabel?: string }
const props = withDefaults(
  defineProps<{
    modelValue: string
    options: (string | Opt)[]
    placeholder?: string
    small?: boolean
    /** title of the phone sheet; defaults to the field's label */
    title?: string
  }>(),
  { placeholder: 'Pilih', small: false },
)
const emit = defineEmits<{ 'update:modelValue': [string] }>()

const opts = computed<Opt[]>(() =>
  props.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o)),
)
const selected = computed(() => opts.value.find((o) => o.value === props.modelValue))

/* phones: the same-looking field opens a bottom sheet with big rows instead of a
 * popup list. Its title is the field's label (the <label> it sits in), so call
 * sites don't have to repeat it. */
const phone = usePhone()
const open = ref(false)
const trigger = ref<HTMLButtonElement>()
const list = ref<HTMLElement>()
const sheetTitle = ref('')
function labelText(): string {
  const label = trigger.value?.closest('label')
  const first = label?.firstElementChild
  if (first && !first.contains(trigger.value!)) return first.textContent?.trim() || ''
  return ''
}
async function openSheet() {
  sheetTitle.value = props.title || labelText() || props.placeholder
  open.value = true
  await nextTick()
  list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' })
}
function choose(v: string) {
  emit('update:modelValue', v)
  open.value = false
}
</script>

<template>
  <template v-if="phone">
    <button
      ref="trigger"
      type="button"
      class="inline-flex items-center justify-between gap-2 max-w-full min-w-0 bg-white border border-sand-line2 rounded-[11px] text-ink outline-none focus-visible:border-teal-600"
      :class="[small ? 'px-[11px] py-[8px] text-[14px]' : 'px-[13px] py-[11px] text-[14px] w-full', open ? 'border-teal-600' : '']"
      aria-haspopup="dialog"
      @click="openSheet"
    >
      <span class="min-w-0 truncate text-left" :class="selected ? '' : 'text-muted'">{{ selected ? (selected.selectedLabel || selected.label) : placeholder }}</span>
      <i class="i-lucide-chevron-down text-[16px] text-muted shrink-0" aria-hidden="true" />
    </button>
    <CoreDialog v-model:open="open" side="center" top :title="sheetTitle">
      <div ref="list" role="listbox" :aria-label="sheetTitle" class="flex flex-col gap-[2px] -mx-2">
        <CoreSheetItem v-for="o in opts" :key="o.value" role="option" :active="o.value === modelValue" @click="choose(o.value)">{{ o.label }}</CoreSheetItem>
      </div>
    </CoreDialog>
  </template>
  <SelectRoot v-else :model-value="modelValue" @update:model-value="emit('update:modelValue', $event as string)">
    <SelectTrigger
      class="inline-flex items-center justify-between gap-2 max-w-full min-w-0 bg-white border border-sand-line2 rounded-[11px] text-ink outline-none data-[state=open]:border-teal-600"
      :class="small ? 'px-[11px] py-[8px] text-[14px]' : 'px-[13px] py-[11px] text-[14px] w-full'"
    >
      <SelectValue :placeholder="placeholder" class="min-w-0 truncate text-left">
        <template v-if="selected">{{ selected.selectedLabel || selected.label }}</template>
      </SelectValue>
      <SelectIcon class="shrink-0"><i class="i-lucide-chevron-down text-[16px] text-muted" /></SelectIcon>
    </SelectTrigger>
    <SelectPortal>
      <SelectContent
        position="popper"
        :side-offset="6"
        class="z-[80] min-w-[--reka-select-trigger-width] max-w-[calc(100vw-32px)] max-h-[min(56dvh,264px)] overflow-y-auto bg-white border border-sand-line2 rounded-field p-[6px] shadow-drop"
      >
        <SelectViewport>
          <SelectItem
            v-for="o in opts"
            :key="o.value"
            :value="o.value"
            class="flex items-center justify-between gap-3 px-[10px] py-[8px] rounded-[9px] text-[14px] text-ink cursor-pointer outline-none data-[highlighted]:bg-sand-100 data-[state=checked]:text-teal-700 data-[state=checked]:font-600"
          >
            <SelectItemText>{{ o.label }}</SelectItemText>
            <SelectItemIndicator><i class="i-lucide-check text-[14px] text-teal-600" /></SelectItemIndicator>
          </SelectItem>
        </SelectViewport>
      </SelectContent>
    </SelectPortal>
  </SelectRoot>
</template>
