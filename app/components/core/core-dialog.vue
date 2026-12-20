<script setup lang="ts">
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogClose } from 'reka-ui'

const props = withDefaults(
  defineProps<{
    open: boolean
    side?: 'right' | 'center'
    width?: number
    title?: string
    /** above other dialogs (a confirm asked from inside a drawer) */
    top?: boolean
  }>(),
  { side: 'right', width: 520 },
)
const emit = defineEmits<{ 'update:open': [boolean] }>()

// px width is applied only from `md`/`sm` up (see classes); mobile is a
// full-width bottom sheet. Exposed as a CSS var so breakpoint classes can use it.
const widthVar = computed(() => ({ '--dlg-w': props.width + 'px' }))
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay data-dialog-scrim class="fixed inset-0 bg-[rgba(16,38,43,.34)]" :class="top ? 'z-[80]' : 'z-[60]'" />

      <!-- right drawer (desktop) / bottom sheet (mobile): content IS the panel -->
      <DialogContent
        v-if="side === 'right'"
        class="fixed z-[70] bg-paper flex flex-col outline-none
               inset-x-0 bottom-0 max-h-[90dvh] pb-[var(--safe-b)] md:pb-0 rounded-t-hero anim-sheet-up shadow-[0_-16px_44px_-16px_rgba(16,38,43,.4)]
               md:inset-auto md:right-0 md:top-0 md:bottom-auto md:h-full md:max-h-none md:w-[var(--dlg-w)] md:max-w-[96vw] md:rounded-none md:anim-sheet md:shadow-drawer"
        :style="widthVar"
      >
        <div class="mx-auto mt-[8px] mb-[2px] h-1 w-10 rounded-full bg-sand-line2 md:hidden" />
        <div class="flex items-center justify-between p-[14px_18px] md:p-[20px_24px] border-b border-sand-line shrink-0">
          <DialogTitle class="font-display text-[20px] md:text-[20px] font-600">{{ title }}</DialogTitle>
          <!-- header actions sit beside the close button -->
          <div v-if="$slots.actions" class="ml-auto mr-2 flex items-center gap-2"><slot name="actions" /></div>
          <DialogClose :aria-label="$t('confirm.close')" class="relative w-[32px] h-[32px] rounded-full bg-white border border-sand-line flex items-center justify-center text-ink-2 hover:border-teal-600 active:bg-sand-100 after:content-[''] after:absolute after:-inset-[6px]">
            <i class="i-lucide-x text-[16px]" />
          </DialogClose>
        </div>
        <div class="flex-1 overflow-y-auto p-[16px_18px] md:p-[20px_24px]"><slot /></div>
        <div v-if="$slots.footer" class="p-[14px_18px] md:p-[16px_24px] border-t border-sand-line shrink-0"><slot name="footer" /></div>
      </DialogContent>

      <!-- center modal (desktop) / bottom sheet (mobile) -->
      <DialogContent
        v-else
        data-dialog-wrap
        :class="top ? 'z-[90]' : 'z-[70]'"
        class="fixed inset-0 flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto outline-none"
      >
        <div
          class="bg-paper flex flex-col w-full max-h-[90dvh] sm:max-h-[92dvh] pb-[var(--safe-b)] sm:pb-0 sm:my-auto
                 rounded-t-hero sm:rounded-hero anim-sheet-up sm:anim-rise shadow-lift
                 sm:w-[var(--dlg-w)] sm:max-w-[94vw]"
          :style="widthVar"
        >
          <div class="mx-auto mt-[8px] mb-[2px] h-1 w-10 rounded-full bg-sand-line2 sm:hidden" />
          <div class="flex items-center justify-between p-[14px_18px] sm:p-[20px_24px] border-b border-sand-line shrink-0">
            <DialogTitle class="font-display text-[20px] sm:text-[20px] font-600">{{ title }}</DialogTitle>
            <!-- header actions sit beside the close button -->
            <div v-if="$slots.actions" class="ml-auto mr-2 flex items-center gap-2"><slot name="actions" /></div>
            <DialogClose :aria-label="$t('confirm.close')" class="relative w-[32px] h-[32px] rounded-full bg-white border border-sand-line flex items-center justify-center text-ink-2 hover:border-teal-600 active:bg-sand-100 after:content-[''] after:absolute after:-inset-[6px]">
              <i class="i-lucide-x text-[16px]" />
            </DialogClose>
          </div>
          <div class="flex-1 overflow-y-auto p-[16px_18px] sm:p-[20px_24px]"><slot /></div>
          <div v-if="$slots.footer" class="p-[14px_18px] sm:p-[16px_24px] border-t border-sand-line shrink-0"><slot name="footer" /></div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
