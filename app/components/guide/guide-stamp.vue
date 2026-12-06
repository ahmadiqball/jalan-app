<script setup lang="ts">
/**
 * One photo as a perforated postage stamp. The strip under the photo carries
 * real information, like a stamp's value: `label` on the left (country,
 * category), `value` + `unit` on the right (places, price). Without a photo it
 * shows a striped stamp with `icon` in `color`.
 */
withDefaults(defineProps<{
  src?: string
  alt?: string
  size?: 'lg' | 'md' | 'sm' | 'xs'
  label?: string
  value?: string | number
  unit?: string
  icon?: string
  color?: string
  lazy?: boolean
}>(), { size: 'md', alt: '', icon: 'i-lucide-image' })

// fit the holes to each side: a whole number of them, so every edge starts and ends the same
const el = ref<HTMLElement | null>(null)
const fit = ref<Record<string, string>>({})
let ro: ResizeObserver | undefined
function measure() {
  const e = el.value
  if (!e) return
  const g = parseFloat(getComputedStyle(e).getPropertyValue('--g')) || 17
  const w = e.offsetWidth, h = e.offsetHeight
  if (!w || !h) return
  fit.value = { '--gx': `${w / Math.max(2, Math.round(w / g))}px`, '--gy': `${h / Math.max(2, Math.round(h / g))}px` }
}
onMounted(() => { measure(); ro = new ResizeObserver(measure); if (el.value) ro.observe(el.value) })
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <span class="pstamp-sh">
    <span ref="el" class="pstamp" :class="size" :style="fit">
      <span class="pstamp-in">
        <span class="pstamp-ph">
          <img v-if="src" :src="src" :alt="alt" :loading="lazy ? 'lazy' : undefined" draggable="false">
          <span v-else class="pstamp-blank" :style="color ? { '--c': color } : undefined"><i :class="icon" aria-hidden="true" /></span>
        </span>
        <span v-if="label || (value !== undefined && value !== '')" class="pstamp-foot">
          <span class="pstamp-lbl">{{ label }}</span>
          <span v-if="value !== undefined && value !== ''" class="pstamp-val">{{ value }}<small v-if="unit">{{ unit }}</small></span>
        </span>
      </span>
    </span>
  </span>
</template>
