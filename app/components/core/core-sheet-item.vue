<script setup lang="ts">
/**
 * One row in a phone bottom sheet (selects and menus): 48px tall, an optional
 * icon, a check when it's the current choice, red when it removes something.
 */
withDefaults(defineProps<{ icon?: string; active?: boolean; danger?: boolean; sub?: string; role?: string }>(), { role: undefined })
defineEmits<{ click: [] }>()
</script>

<template>
  <button
    type="button"
    class="sheet-item"
    :class="{ 'is-on': active, 'is-danger': danger }"
    :role="role"
    :aria-selected="role === 'option' ? !!active : undefined"
    :aria-current="role !== 'option' && active ? 'true' : undefined"
    @click="$emit('click')"
  >
    <i v-if="icon" :class="icon" class="text-[18px] shrink-0 sheet-item-ico" aria-hidden="true" />
    <span class="flex-1 min-w-0 text-left">
      <span class="block truncate"><slot /></span>
      <span v-if="sub" class="block text-[12px] font-500 text-muted truncate">{{ sub }}</span>
    </span>
    <i v-if="active" class="i-lucide-check text-[18px] shrink-0 text-teal-700" aria-hidden="true" />
  </button>
</template>

<style scoped>
.sheet-item { width: 100%; display: flex; align-items: center; gap: 12px; min-height: 48px; padding: 8px 12px; border-radius: 12px; font-size: 15px; font-weight: 600; color: #10262B; transition: background .15s; }
.sheet-item:active { background: #F2EEE4; }
.sheet-item:focus-visible { outline: 2px solid #0E6E76; outline-offset: -2px; }
.sheet-item.is-on { background: #DEEEEC; color: #0E6E76; font-weight: 700; }
.sheet-item.is-danger { color: #C85A28; }
.sheet-item-ico { color: #0E6E76; }
.sheet-item.is-danger .sheet-item-ico { color: #C85A28; }
</style>
