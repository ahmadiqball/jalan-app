<script setup lang="ts">
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel } from 'reka-ui'
import type { Member, PackItem } from '~/types/domain'
import { isPacked, needsBuy } from '~/utils/packing'

/**
 * One packing row. The checkbox is "sudah dikemas" for the signed-in member
 * (shared items: for the group). Everything else — perlu beli, who brings a
 * shared item, delete — lives in one ⋯ menu so the list stays a checklist.
 */
// canEdit defaults to true: an absent Boolean prop would otherwise read as false
const props = withDefaults(defineProps<{ item: PackItem; me: string; members: Member[]; isGroup: boolean; canEdit?: boolean }>(), { canEdit: true })
const emit = defineEmits<{ toggle: []; buy: []; bringer: [id: string | undefined]; remove: [] }>()

const packed = computed(() => isPacked(props.item, props.me))
const buying = computed(() => needsBuy(props.item, props.me))
const firstName = (id?: string) => (id === props.me ? 'kamu' : (props.members.find((m) => m.id === id)?.name || '').split(' ')[0] || '')
const bringerText = computed(() => {
  if (!props.item.shared || !props.isGroup) return ''
  return props.item.bringer ? `Dibawa ${firstName(props.item.bringer)}` : 'Belum ada yang bawa'
})
const uid = useId()

// phones: the ⋯ opens a bottom sheet with the same choices
const phone = usePhone()
const sheet = ref(false)
function act(fn: () => void) { sheet.value = false; fn() }
</script>

<template>
  <li class="flex items-start gap-3 rounded-field pl-3 pr-1 py-2 transition-colors hover:bg-sand-100">
    <CoreCheckbox
      :id="uid"
      class="mt-[2px]"
      :model-value="packed"
      :aria-label="`${item.label}: sudah dikemas`"
      @update:model-value="emit('toggle')"
    />
    <label :for="uid" class="flex-1 min-w-0 cursor-pointer">
      <span class="block text-[14px] leading-snug break-words" :class="packed ? 'line-through text-muted' : 'text-ink'">{{ item.label }}</span>
      <span v-if="item.req || bringerText || buying" class="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[12px]">
        <span v-if="item.req" class="font-700 text-warn-fg">Wajib</span>
        <span v-if="bringerText" :class="item.bringer ? 'text-ink-2' : 'text-warn-fg font-600'">{{ bringerText }}</span>
        <span v-if="buying" class="inline-flex items-center gap-1 rounded-pill bg-sand-100 text-ink font-600 px-2 py-[1px]">
          <i class="i-lucide-shopping-bag text-[12px]" aria-hidden="true" /> Perlu beli
        </span>
      </span>
    </label>

    <template v-if="canEdit && phone">
      <button
        type="button"
        class="w-11 h-11 -my-2 rounded-full text-muted flex items-center justify-center shrink-0 outline-none transition-colors active:bg-sand-100 focus-visible:ring-2 focus-visible:ring-teal-600"
        :aria-label="`Pilihan untuk ${item.label}`"
        aria-haspopup="dialog"
        @click="sheet = true"
      >
        <i class="i-lucide-ellipsis text-[20px]" aria-hidden="true" />
      </button>
      <CoreDialog v-model:open="sheet" side="center" top :title="item.label">
        <div class="flex flex-col gap-[2px] -mx-2">
          <CoreSheetItem icon="i-lucide-shopping-bag" @click="act(() => emit('buy'))">{{ buying ? 'Sudah punya, batal perlu beli' : 'Tandai perlu beli' }}</CoreSheetItem>
          <template v-if="item.shared && isGroup">
            <div class="px-3 pt-3 pb-1 text-[12px] font-700 uppercase tracking-[.06em] text-muted">Siapa yang bawa?</div>
            <CoreSheetItem
              v-for="m in members"
              :key="m.id"
              icon="i-lucide-user-round"
              :active="item.bringer === m.id"
              @click="act(() => emit('bringer', item.bringer === m.id ? undefined : m.id))"
            >
              {{ m.id === me ? 'Aku yang bawa' : m.name.split(' ')[0] }}
            </CoreSheetItem>
          </template>
          <div class="h-px bg-sand-line my-2 mx-3" />
          <CoreSheetItem icon="i-lucide-trash-2" danger @click="act(() => emit('remove'))">Hapus dari daftar</CoreSheetItem>
        </div>
      </CoreDialog>
    </template>
    <DropdownMenuRoot v-else-if="canEdit">
      <DropdownMenuTrigger
        class="w-11 h-11 -my-2 rounded-full text-muted flex items-center justify-center shrink-0 outline-none transition-colors hover:text-ink hover:bg-sand-100 focus-visible:ring-2 focus-visible:ring-teal-600 data-[state=open]:bg-sand-100"
        :aria-label="`Pilihan untuk ${item.label}`"
      >
        <i class="i-lucide-ellipsis text-[20px]" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent align="end" :side-offset="4" class="z-[80] min-w-[220px] bg-white border border-sand-line2 rounded-card shadow-drop p-[6px]">
          <DropdownMenuItem class="pack-menu-item" @select="emit('buy')">
            <i class="i-lucide-shopping-bag text-[16px] text-ink-2" aria-hidden="true" />
            {{ buying ? 'Sudah punya, batal perlu beli' : 'Tandai perlu beli' }}
          </DropdownMenuItem>
          <template v-if="item.shared && isGroup">
            <DropdownMenuSeparator class="h-px bg-sand-line my-1" />
            <DropdownMenuLabel class="px-3 pt-1 pb-1 text-[12px] font-600 text-muted">Siapa yang bawa?</DropdownMenuLabel>
            <DropdownMenuItem v-for="m in members" :key="m.id" class="pack-menu-item" @select="emit('bringer', item.bringer === m.id ? undefined : m.id)">
              <i :class="item.bringer === m.id ? 'i-lucide-check text-teal-700' : ''" class="w-4 text-[16px]" aria-hidden="true" />
              {{ m.id === me ? 'Aku yang bawa' : m.name.split(' ')[0] }}
            </DropdownMenuItem>
          </template>
          <DropdownMenuSeparator class="h-px bg-sand-line my-1" />
          <DropdownMenuItem class="pack-menu-item text-warn-fg" @select="emit('remove')">
            <i class="i-lucide-trash-2 text-[16px]" aria-hidden="true" /> Hapus dari daftar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </li>
</template>

<style scoped>
.pack-menu-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 10px;
  font-size: 14px;
  cursor: pointer;
  outline: none;
}
.pack-menu-item[data-highlighted] {
  background: var(--sand-100, #f1eee1);
}
</style>
