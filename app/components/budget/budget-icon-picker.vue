<script setup lang="ts">
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem } from 'reka-ui'
import { ICON_CHOICES } from '~/utils/categories'

/**
 * A category's icon; on click it lets you change it. The icon takes the text
 * color, the category's own color lives in the dot next to it. The trigger is a
 * 44px target around a 36px square.
 */
const props = defineProps<{ icon: string; label: string; disabled?: boolean }>()
const emit = defineEmits<{ select: [string] }>()

// phones: the icon grid opens in a bottom sheet, with bigger squares
const phone = usePhone()
const sheet = ref(false)
function pick(ic: string) { sheet.value = false; emit('select', ic) }
</script>

<template>
  <template v-if="phone">
    <button
      type="button"
      class="w-11 h-11 -m-1 flex items-center justify-center shrink-0 outline-none group/icon"
      :disabled="disabled"
      :aria-label="disabled ? undefined : label"
      :aria-hidden="disabled || undefined"
      :tabindex="disabled ? -1 : undefined"
      aria-haspopup="dialog"
      @click.stop="sheet = true"
    >
      <span class="w-9 h-9 rounded-[10px] bg-paper text-ink-2 flex items-center justify-center group-focus-visible/icon:ring-2 group-focus-visible/icon:ring-teal-600" :class="sheet ? 'ring-2 ring-teal-600' : ''">
        <i :class="props.icon" class="text-[16px]" aria-hidden="true" />
      </span>
    </button>
    <CoreDialog v-model:open="sheet" side="center" top :title="label">
      <div class="grid grid-cols-5 gap-2" role="listbox" :aria-label="label">
        <button
          v-for="ic in ICON_CHOICES"
          :key="ic"
          type="button"
          role="option"
          :aria-selected="ic === props.icon"
          class="aspect-square rounded-[12px] flex items-center justify-center text-ink-2 bg-white border active:bg-sand-100"
          :class="ic === props.icon ? 'border-teal-600 ring-2 ring-teal-600 text-teal-700' : 'border-sand-line2'"
          @click="pick(ic)"
        >
          <i :class="ic" class="text-[22px]" aria-hidden="true" />
        </button>
      </div>
    </CoreDialog>
  </template>
  <DropdownMenuRoot v-else>
    <DropdownMenuTrigger
      class="w-11 h-11 -m-1 flex items-center justify-center shrink-0 outline-none group/icon"
      :class="disabled ? 'cursor-default' : 'cursor-pointer'"
      :disabled="disabled"
      :aria-label="disabled ? undefined : label"
      :aria-hidden="disabled || undefined"
      :tabindex="disabled ? -1 : undefined"
      @click.stop
    >
      <span
        class="w-9 h-9 rounded-[10px] bg-paper text-ink-2 flex items-center justify-center transition-colors group-data-[state=open]/icon:ring-2 group-data-[state=open]/icon:ring-teal-600 group-focus-visible/icon:ring-2 group-focus-visible/icon:ring-teal-600"
        :class="disabled ? '' : 'group-hover/icon:bg-sand-100'"
      >
        <i :class="props.icon" class="text-[16px]" aria-hidden="true" />
      </span>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="start"
        :side-offset="6"
        class="z-[80] bg-white border border-sand-line2 rounded-card shadow-drop p-2 grid grid-cols-4 gap-1"
      >
        <DropdownMenuItem
          v-for="ic in ICON_CHOICES"
          :key="ic"
          class="w-10 h-10 rounded-[8px] flex items-center justify-center cursor-pointer outline-none text-ink-2 data-[highlighted]:bg-sand-100"
          :class="ic === props.icon ? 'ring-2 ring-teal-600 text-teal-700' : ''"
          @select="emit('select', ic)"
        >
          <i :class="ic" class="text-[16px]" aria-hidden="true" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
