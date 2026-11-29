<script setup lang="ts">
/** an empty day; on a Rute Kelana route it offers Kurasi first, manual second */
defineProps<{ kurasi?: boolean }>()
defineEmits<{ add: []; kurasi: [] }>()
</script>

<template>
  <div class="border border-dashed border-sand-line3 rounded-card p-9 flex flex-col items-center gap-3 text-center">
    <div class="w-[52px] h-[52px] rounded-full bg-teal-100 flex items-center justify-center text-teal-700" aria-hidden="true">
      <i class="i-lucide-calendar-plus text-[24px]" />
    </div>
    <div class="text-[14px] text-ink-2 max-w-[280px]">Belum ada aktivitas di hari ini</div>
    <div v-if="kurasi" class="flex flex-wrap justify-center gap-2">
      <CoreButton variant="primary" class="!min-h-11 !px-5 !py-2 !text-[14px]" @click="$emit('kurasi')">
        <i class="i-lucide-library" aria-hidden="true" /> Tambah dari Kurasi
      </CoreButton>
      <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="$emit('add')">Isi manual</CoreButton>
    </div>
    <CoreButton v-else variant="teal" class="!bg-teal-100 !text-teal-700 !px-[18px] !py-[10px] !text-[13.5px] hover:!bg-teal-deep" @click="$emit('add')">
      Tambah aktivitas
    </CoreButton>
  </div>
</template>
