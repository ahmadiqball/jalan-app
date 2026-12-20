<script setup lang="ts">
import type { Day } from '~/types/domain'
import { shortRp } from '~/utils/format'
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from 'reka-ui'

const props = withDefaults(defineProps<{ days: Day[]; selected: number; stickyTop?: number; counts?: string[] }>(), { stickyTop: 0 })
/** move: the plan of day `from` goes to date `to` (the dates themselves stay put) */
const emit = defineEmits<{ select: [number]; add: []; move: [from: number, to: number] }>()

const total = (d: Day) => d.acts.reduce((n, a) => n + a.cost, 0)
// show the day's name, or a neutral "Hari N" when it has none (no forced name)
const dayName = (d: Day | undefined, i: number) => (d?.title && d.title !== 'Belum diberi nama' ? d.title : 'Hari ' + (i + 1))
const currentDay = computed(() => props.days[props.selected] || props.days[0])
const canMove = computed(() => props.days.length > 1)

/* after a move: mark the row that moved, and keep keyboard focus on its arrow
 * so pressing it again keeps moving the same day */
const moved = ref(-1)
let movedTimer: ReturnType<typeof setTimeout> | undefined
async function move(from: number, to: number, where: 'rail' | 'sheet') {
  if (to < 0 || to >= props.days.length) return
  emit('move', from, to)
  moved.value = to
  clearTimeout(movedTimer)
  movedTimer = setTimeout(() => { moved.value = -1 }, 900)
  await nextTick()
  const dir = to < from ? 'up' : 'down'
  const btn = document.querySelector<HTMLButtonElement>(`[data-move="${where}-${dir}-${to}"]`)
  if (btn && !btn.disabled) btn.focus()
  else document.querySelector<HTMLButtonElement>(`[data-move="${where}-${dir === 'up' ? 'down' : 'up'}-${to}"]`)?.focus()
}

/* laptop: drag a day by its row (the grip shows it can be grabbed). While dragging,
 * a line shows where it will land: above or below the row under the pointer. */
const dragFrom = ref(-1)
const dropAt = ref(-1) // insert position among the current rows (0..days.length)
function onDragStart(e: DragEvent, i: number) {
  dragFrom.value = i
  e.dataTransfer?.setData('text/plain', String(i)) // Firefox only drags with data
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDragOver(e: DragEvent, i: number) {
  if (dragFrom.value < 0) return
  e.preventDefault()
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  dropAt.value = e.clientY < r.top + r.height / 2 ? i : i + 1
}
function onDrop(e: DragEvent) {
  e.preventDefault()
  const from = dragFrom.value
  const at = dropAt.value
  onDragEnd()
  if (from < 0 || at < 0) return
  const to = at > from ? at - 1 : at
  if (to !== from) move(from, to, 'rail')
}
function onDragEnd() { dragFrom.value = -1; dropAt.value = -1 }
// a line only where the day would actually move to (not right around itself)
const lineAt = computed(() => (dropAt.value < 0 || dropAt.value === dragFrom.value || dropAt.value === dragFrom.value + 1 ? -1 : dropAt.value))

// phone: reordering lives in a bottom sheet opened from the day picker
const sorting = ref(false)
</script>

<template>
  <!-- mobile: compact day dropdown -->
  <div class="w-full md:hidden">
    <DropdownMenuRoot>
      <DropdownMenuTrigger class="w-full flex items-center justify-between gap-2 bg-white border border-sand-line2 rounded-field px-[14px] py-[10px] outline-none data-[state=open]:border-teal-600">
        <span class="flex items-center gap-[10px] min-w-0 text-left">
          <i class="i-lucide-calendar-days text-[16px] text-teal-700 shrink-0" />
          <span class="min-w-0">
            <span class="block money text-[12px] text-muted leading-none">{{ currentDay?.date }}</span>
            <span class="block text-[14px] font-700 truncate leading-tight">{{ dayName(currentDay, selected) }}</span>
          </span>
        </span>
        <i class="i-lucide-chevron-down text-[20px] text-muted transition-transform data-[state=open]:rotate-180" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent
          align="start"
          :side-offset="6"
          class="z-[80] bg-white border border-sand-line2 rounded-card shadow-drop p-[6px] max-h-[62dvh] overflow-y-auto"
          :style="{ width: 'var(--reka-dropdown-menu-trigger-width)' }"
        >
          <DropdownMenuItem
            v-for="(d, i) in days"
            :key="i"
            class="flex items-center gap-2 rounded-field px-[14px] py-[11px] cursor-pointer outline-none transition-colors data-[highlighted]:bg-sand-100"
            :class="i === selected ? 'bg-teal-100' : ''"
            @select="emit('select', i)"
          >
            <span class="flex-1 min-w-0">
              <span class="block money text-[12px]" :class="i === selected ? 'text-teal-700' : 'text-muted'">{{ d.date }}</span>
              <span class="block text-[14px] truncate" :class="i === selected ? 'text-teal-700 font-700' : 'text-ink font-500'">{{ dayName(d, i) }}</span>
              <span v-if="counts?.[i]" class="block text-[12px] text-muted">{{ counts[i] }}</span>
            </span>
            <span v-if="total(d)" class="money text-[12px] shrink-0" :class="i === selected ? 'text-teal-700' : 'text-muted'">{{ shortRp(total(d)) }}</span>
            <i v-if="i === selected" class="i-lucide-check text-[16px] text-teal-700 shrink-0" />
          </DropdownMenuItem>
          <DropdownMenuSeparator class="h-px bg-sand-line my-[5px]" />
          <DropdownMenuItem
            class="flex items-center gap-2 rounded-field px-[14px] py-[11px] text-[14px] font-600 text-teal-700 cursor-pointer outline-none data-[highlighted]:bg-sand-100"
            @select="emit('add')"
          >
            <i class="i-lucide-plus text-[16px]" /> Tambah hari
          </DropdownMenuItem>
          <DropdownMenuItem
            v-if="canMove"
            class="flex items-center gap-2 rounded-field px-[14px] py-[11px] text-[14px] font-600 text-teal-700 cursor-pointer outline-none data-[highlighted]:bg-sand-100"
            @select="sorting = true"
          >
            <i class="i-lucide-arrow-up-down text-[16px]" /> Ubah urutan hari
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>

    <CoreDialog v-model:open="sorting" title="Ubah urutan hari">
      <p class="text-[14px] leading-[1.5] text-ink-2 mb-3">
        Geser rencana sebuah hari ke atas atau ke bawah. Aktivitas, nama hari, dan outfitnya ikut pindah; tanggalnya tetap.
      </p>
      <ol class="flex flex-col gap-2">
        <li
          v-for="(d, i) in days"
          :key="i"
          class="flex items-center gap-3 rounded-field border bg-white pl-[14px] pr-[6px] py-[6px] transition-colors duration-500"
          :class="moved === i ? 'border-teal-600 bg-teal-100' : 'border-sand-line2'"
        >
          <span class="flex-1 min-w-0">
            <span class="block money text-[12px] text-muted">{{ d.date }}</span>
            <span class="block text-[15px] font-700 text-ink truncate">{{ dayName(d, i) }}</span>
          </span>
          <button
            type="button"
            class="sort-btn"
            :data-move="`sheet-up-${i}`"
            :disabled="i === 0"
            :aria-label="`Geser ${dayName(d, i)} ke hari sebelumnya`"
            @click="move(i, i - 1, 'sheet')"
          >
            <i class="i-lucide-arrow-up text-[18px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="sort-btn"
            :data-move="`sheet-down-${i}`"
            :disabled="i === days.length - 1"
            :aria-label="`Geser ${dayName(d, i)} ke hari berikutnya`"
            @click="move(i, i + 1, 'sheet')"
          >
            <i class="i-lucide-arrow-down text-[18px]" aria-hidden="true" />
          </button>
        </li>
      </ol>
      <CoreButton variant="primary" class="w-full mt-4" @click="sorting = false">Selesai</CoreButton>
    </CoreDialog>
  </div>

  <!-- desktop: vertical rail. Drag a day to reorder it, or use its up/down arrows
       (they show on the open day, and on the others when hovered or focused) -->
  <div
    class="hidden md:flex md:w-[212px] md:shrink-0 md:self-start md:sticky md:flex-col gap-2"
    :style="props.stickyTop ? { top: props.stickyTop + 'px' } : {}"
  >
    <div
      v-for="(d, i) in days"
      :key="i"
      class="rail-row group relative rounded-field transition-colors duration-500"
      :class="[i === selected ? 'is-on' : 'hover:bg-sand-100', moved === i ? 'is-moved' : '', dragFrom === i ? 'is-dragged' : '', lineAt === i ? 'drop-before' : '', lineAt === i + 1 && i === days.length - 1 ? 'drop-after' : '']"
      :draggable="canMove ? 'true' : undefined"
      :data-day-row="i"
      @dragstart="onDragStart($event, i)"
      @dragover="onDragOver($event, i)"
      @drop="onDrop"
      @dragend="onDragEnd"
    >
      <i
        v-if="canMove"
        class="rail-grip i-lucide-grip-vertical absolute left-[3px] top-1/2 -translate-y-1/2 text-[14px] pointer-events-none"
        :class="i === selected ? '' : 'opacity-0 group-hover:opacity-100'"
        aria-hidden="true"
      />
      <button
        class="w-full text-left rounded-field p-[11px_13px]"
        :class="canMove ? 'pl-[19px] pr-[32px] cursor-grab active:cursor-grabbing' : ''"
        :aria-current="i === selected ? 'true' : undefined"
        @click="emit('select', i)"
      >
        <div class="flex justify-between items-center gap-1">
          <span class="money text-[12px]" :class="i === selected ? 'text-teal-700' : 'text-muted'">{{ d.date }}</span>
          <span v-if="total(d)" class="money text-[12px]" :class="i === selected ? 'text-teal-700' : 'text-muted'">{{ shortRp(total(d)) }}</span>
        </div>
        <div class="text-[14px] mt-[3px] truncate" :class="i === selected ? 'text-teal-700 font-700' : 'text-ink font-500'">
          {{ dayName(d, i) }}
        </div>
        <div v-if="counts?.[i]" class="flex items-center gap-[5px] text-[12px] font-700 mt-[2px]" :class="i === selected ? 'text-teal-700' : 'text-muted'">
          <i class="i-lucide-users text-[12px]" aria-hidden="true" />{{ counts[i] }}
        </div>
      </button>
      <div
        v-if="canMove"
        class="rail-arrows absolute right-[4px] top-1/2 -translate-y-1/2 flex flex-col"
        :class="i === selected ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'"
      >
        <button
          type="button"
          class="rail-btn"
          :data-move="`rail-up-${i}`"
          :disabled="i === 0"
          :title="`Geser ke hari sebelumnya`"
          :aria-label="`Geser ${dayName(d, i)} ke hari sebelumnya`"
          @click="move(i, i - 1, 'rail')"
        >
          <i class="i-lucide-chevron-up text-[15px]" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="rail-btn"
          :data-move="`rail-down-${i}`"
          :disabled="i === days.length - 1"
          :title="`Geser ke hari berikutnya`"
          :aria-label="`Geser ${dayName(d, i)} ke hari berikutnya`"
          @click="move(i, i + 1, 'rail')"
        >
          <i class="i-lucide-chevron-down text-[15px]" aria-hidden="true" />
        </button>
      </div>
    </div>
    <button
      class="text-left rounded-field p-[11px_13px] text-[14px] font-600 text-muted border border-dashed border-sand-line3 hover:border-teal-600 hover:text-teal-700 transition-colors whitespace-nowrap"
      @click="emit('add')"
    >
      <i class="i-lucide-plus text-[16px]" aria-hidden="true" /> Tambah hari
    </button>
  </div>
</template>

<style scoped>
.rail-row.is-on { background: #DEEEEC; }
.rail-row.is-moved { box-shadow: 0 0 0 2px #0E6E76; }
.rail-arrows, .rail-grip { transition: opacity .15s; }
.rail-grip { color: #A9B3B0; }
.rail-row.is-dragged { opacity: .45; }
.rail-row.drop-before::before, .rail-row.drop-after::after { content: ''; position: absolute; left: 6px; right: 6px; height: 3px; border-radius: 3px; background: #0E6E76; pointer-events: none; }
.rail-row.drop-before::before { top: -6px; }
.rail-row.drop-after::after { bottom: -6px; }
.rail-btn { width: 22px; height: 18px; display: flex; align-items: center; justify-content: center; border-radius: 5px; color: #6B7B7E; transition: color .15s; }
.rail-btn:hover:not(:disabled) { color: #0E6E76; }
.rail-btn:disabled { color: #D3CCBC; cursor: default; }
.rail-btn:focus-visible, .sort-btn:focus-visible { outline: 2px solid #0E6E76; outline-offset: 1px; }
.sort-btn { width: 44px; height: 44px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border-radius: 12px; color: #10262B; border: 1px solid #E4DDCC; background: #FBFAF5; }
.sort-btn:active:not(:disabled) { background: #DEEEEC; }
.sort-btn:disabled { color: #C9C2B2; }
@media (hover: none) { .rail-arrows { opacity: 1 !important; } }
</style>
