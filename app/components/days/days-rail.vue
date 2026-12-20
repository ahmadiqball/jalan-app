<script setup lang="ts">
import type { Day } from '~/types/domain'
import { shortRp } from '~/utils/format'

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

/* phone: the day button opens a bottom sheet to pick a day; "Ubah urutan" in its
 * header turns the same sheet into the reorder list (drag by the grip, or chevrons) */
const sheet = ref(false)
const sorting = ref(false)
watch(sheet, (v) => { if (!v) { sorting.value = false; endTouchDrag() } })
function pick(i: number) { emit('select', i); sheet.value = false }
function addDay() { emit('add'); sheet.value = false }

/* touch drag by the grip (pointer events: browser drag-and-drop doesn't do touch).
 * The grip has touch-action:none, so only it drags; the rest of the list scrolls. */
const list = ref<HTMLElement>()
const tFrom = ref(-1)
const tTo = ref(-1)
const tDy = ref(0)
let startY = 0
let scrollStart = 0
// the sheet's body is what scrolls (CoreDialog), not the list itself
const scroller = () => list.value?.closest<HTMLElement>('.overflow-y-auto') ?? null
function onGripDown(e: PointerEvent, i: number) {
  if (e.button !== 0 && e.pointerType === 'mouse') return
  e.preventDefault()
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  tFrom.value = i
  tTo.value = i
  tDy.value = 0
  startY = e.clientY
  scrollStart = scroller()?.scrollTop ?? 0
}
function onGripMove(e: PointerEvent) {
  const sc = scroller()
  if (tFrom.value < 0 || !list.value || !sc) return
  // nudge the sheet when the finger reaches its top or bottom edge
  const box = sc.getBoundingClientRect()
  if (e.clientY < box.top + 40) sc.scrollTop -= 8
  else if (e.clientY > box.bottom - 40) sc.scrollTop += 8
  tDy.value = e.clientY - startY + (sc.scrollTop - scrollStart)
  // landing index = how many other rows have their middle above the finger
  let n = 0
  list.value.querySelectorAll<HTMLElement>('[data-sort-row]').forEach((el) => {
    if (Number(el.dataset.sortRow) === tFrom.value) return
    const r = el.getBoundingClientRect()
    if (r.top + r.height / 2 < e.clientY) n++
  })
  tTo.value = n
}
function onGripUp() {
  const from = tFrom.value
  const to = tTo.value
  endTouchDrag()
  if (from >= 0 && to >= 0 && to !== from) move(from, to, 'sheet')
}
function endTouchDrag() { tFrom.value = -1; tTo.value = -1; tDy.value = 0 }
// where the landing line shows, in rows as they are now: before row k, or after the last
const tLine = computed(() => {
  if (tFrom.value < 0 || tTo.value === tFrom.value) return { before: -1, after: false }
  const others = props.days.map((_, i) => i).filter((i) => i !== tFrom.value)
  return tTo.value < others.length ? { before: others[tTo.value]!, after: false } : { before: -1, after: true }
})
</script>

<template>
  <!-- mobile: the day button opens a bottom sheet (a dropdown sank below the fold
       on long trips); reordering happens in the same sheet -->
  <div
    class="day-pin md:hidden sticky z-20 w-[calc(100%+16px)] -mx-2 px-2 py-[6px] -my-[6px] bg-white"
    :style="{ top: props.stickyTop + 'px' }"
  >
    <button
      type="button"
      class="w-full flex items-center justify-between gap-2 bg-white border border-sand-line2 rounded-field px-[14px] py-[10px] outline-none focus-visible:border-teal-600"
      :aria-label="`Pilih hari: ${currentDay?.date}, ${dayName(currentDay, selected)}`"
      aria-haspopup="dialog"
      @click="sheet = true"
    >
      <span class="flex items-center gap-[10px] min-w-0 text-left">
        <i class="i-lucide-calendar-days text-[16px] text-teal-700 shrink-0" aria-hidden="true" />
        <span class="min-w-0">
          <span class="block money text-[12px] text-muted leading-none">{{ currentDay?.date }}</span>
          <span class="block text-[14px] font-700 truncate leading-tight">{{ dayName(currentDay, selected) }}</span>
        </span>
      </span>
      <i class="i-lucide-chevron-down text-[20px] text-muted" aria-hidden="true" />
    </button>

    <CoreDialog v-model:open="sheet" :title="sorting ? 'Ubah urutan hari' : 'Pilih hari'">
      <template #actions>
        <button v-if="canMove && !sorting" type="button" class="sheet-pill" @click="sorting = true">
          <i class="i-lucide-arrow-up-down text-[15px]" aria-hidden="true" /> Ubah urutan
        </button>
        <button v-else-if="sorting" type="button" class="sheet-pill" @click="sorting = false">
          <i class="i-lucide-check text-[15px]" aria-hidden="true" /> Selesai
        </button>
      </template>

      <!-- pick a day -->
      <ol v-if="!sorting" class="flex flex-col gap-1 -mx-1">
        <li v-for="(d, i) in days" :key="i">
          <button
            type="button"
            class="w-full flex items-center gap-3 rounded-field px-[12px] py-[10px] text-left transition-colors"
            :class="i === selected ? 'bg-teal-100' : 'active:bg-sand-100'"
            :aria-current="i === selected ? 'true' : undefined"
            @click="pick(i)"
          >
            <span class="w-5 shrink-0 text-[12px] font-800 text-teal-700">{{ i + 1 }}</span>
            <span class="flex-1 min-w-0">
              <span class="block money text-[12px]" :class="i === selected ? 'text-teal-700' : 'text-muted'">{{ d.date }}</span>
              <span class="block text-[15px] truncate" :class="i === selected ? 'text-teal-700 font-700' : 'text-ink font-600'">{{ dayName(d, i) }}</span>
              <span v-if="counts?.[i]" class="block text-[12px] text-muted">{{ counts[i] }}</span>
            </span>
            <span v-if="total(d)" class="money text-[12px] shrink-0" :class="i === selected ? 'text-teal-700' : 'text-muted'">{{ shortRp(total(d)) }}</span>
          </button>
        </li>
      </ol>

      <!-- reorder: drag by the grip, or one step with the chevrons -->
      <template v-else>
        <p class="text-[13.5px] leading-[1.5] text-ink-2 mb-3">
          Seret <i class="i-lucide-grip-vertical align-[-2px]" aria-label="pegangan" /> atau pakai panah. Aktivitas, nama hari, dan outfit ikut pindah; tanggalnya tetap.
        </p>
        <ol ref="list" class="flex flex-col gap-2 relative">
          <li
            v-for="(d, i) in days"
            :key="i"
            :data-sort-row="i"
            class="sort-row relative flex items-center gap-1 rounded-field border bg-white pl-[2px] pr-[2px] py-[2px]"
            :class="[
              moved === i ? 'is-moved' : 'border-sand-line2',
              tFrom === i ? 'is-lifted' : '',
              tLine.before === i ? 'drop-before' : '',
              tLine.after && i === days.length - 1 ? 'drop-after' : '',
            ]"
            :style="tFrom === i ? { transform: `translateY(${tDy}px)` } : {}"
          >
            <span
              class="sort-grip"
              :aria-label="`Seret ${dayName(d, i)}`"
              @pointerdown="onGripDown($event, i)"
              @pointermove="onGripMove"
              @pointerup="onGripUp"
              @pointercancel="endTouchDrag"
            >
              <i class="i-lucide-grip-vertical text-[18px]" aria-hidden="true" />
            </span>
            <span class="flex-1 min-w-0 py-[6px]">
              <span class="block money text-[12px] text-muted">{{ d.date }}</span>
              <span class="block text-[15px] font-700 text-ink truncate">{{ dayName(d, i) }}</span>
            </span>
            <button
              type="button"
              class="sort-chev"
              :data-move="`sheet-up-${i}`"
              :disabled="i === 0"
              :aria-label="`Geser ${dayName(d, i)} ke hari sebelumnya`"
              @click="move(i, i - 1, 'sheet')"
            >
              <i class="i-lucide-chevron-up text-[20px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="sort-chev"
              :data-move="`sheet-down-${i}`"
              :disabled="i === days.length - 1"
              :aria-label="`Geser ${dayName(d, i)} ke hari berikutnya`"
              @click="move(i, i + 1, 'sheet')"
            >
              <i class="i-lucide-chevron-down text-[20px]" aria-hidden="true" />
            </button>
          </li>
        </ol>
      </template>

      <template v-if="!sorting" #footer>
        <button type="button" class="w-full h-11 rounded-field border border-dashed border-sand-line3 text-[14px] font-700 text-teal-700 flex items-center justify-center gap-2 active:bg-sand-100" @click="addDay">
          <i class="i-lucide-plus text-[16px]" aria-hidden="true" /> Tambah hari
        </button>
      </template>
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
.rail-btn:focus-visible { outline: 2px solid #0E6E76; outline-offset: 1px; }
.day-pin { box-shadow: 0 10px 12px -12px rgba(16,38,43,.35); }
.sheet-pill { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid #E4DDCC; background: #fff; font-size: 13px; font-weight: 700; color: #0E6E76; }
.sheet-pill:active { background: #F2EEE4; }
.sort-grip { width: 34px; height: 44px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; color: #A9B3B0; touch-action: none; cursor: grab; border-radius: 10px; }
.sort-row.is-lifted .sort-grip { color: #0E6E76; cursor: grabbing; }
.sort-chev { width: 38px; height: 44px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; color: #33474C; border-radius: 10px; }
.sort-chev:active:not(:disabled) { color: #0E6E76; background: #F2EEE4; }
.sort-chev:disabled { color: #D3CCBC; }
.sort-chev:focus-visible { outline: 2px solid #0E6E76; outline-offset: -2px; }
.sort-row { transition: border-color .5s, background .5s; }
.sort-row.is-moved { border-color: #0E6E76; background: #DEEEEC; }
.sort-row.is-lifted { z-index: 2; border-color: #0E6E76; box-shadow: 0 14px 26px -12px rgba(16,38,43,.5); transition: none; }
.sort-row.drop-before::before, .sort-row.drop-after::after { content: ''; position: absolute; left: 8px; right: 8px; height: 3px; border-radius: 3px; background: #0E6E76; pointer-events: none; }
.sort-row.drop-before::before { top: -6px; }
.sort-row.drop-after::after { bottom: -6px; }
@media (hover: none) { .rail-arrows { opacity: 1 !important; } }
</style>
