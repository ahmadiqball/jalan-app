<script setup lang="ts">
/** Admin single-image field: big preview box + upload button + URL below. The size limit is on the box; a refused or failed upload says why underneath. */
withDefaults(defineProps<{ modelValue?: string; label: string; hint?: string; boxClass?: string }>(), { modelValue: '' })
const emit = defineEmits<{ 'update:modelValue': [string] }>()
const { uploading, error, upload, clearError } = useImageUpload()
const input = ref<HTMLInputElement | null>(null)
async function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  const url = await upload(el.files?.[0])
  if (url) emit('update:modelValue', url)
  el.value = ''
}
</script>

<template>
  <div class="flex flex-col gap-[6px]">
    <div class="text-[12px] text-muted font-600 flex items-center justify-between">
      <span>{{ label }}</span>
      <button type="button" class="text-teal-700 font-600 flex items-center gap-1 disabled:opacity-50" :disabled="uploading" @click="input?.click()"><i class="i-lucide-upload text-[12px]" /> {{ uploading ? 'Mengunggah…' : 'Unggah' }}</button>
    </div>

    <!-- big preview / upload box -->
    <div class="relative rounded-card border border-dashed border-sand-line2 bg-paper overflow-hidden" :class="boxClass || 'h-[176px]'">
      <img v-if="modelValue" :src="modelValue" alt="" class="w-full h-full object-contain">
      <button
        v-else type="button" class="w-full h-full flex flex-col items-center justify-center gap-2 text-muted hover:text-teal-700 hover:bg-sand-100 transition-colors disabled:opacity-60"
        :disabled="uploading" @click="input?.click()"
      >
        <i class="i-lucide-image-plus text-[24px]" />
        <span class="text-[12px] font-600">Unggah gambar</span>
        <span class="text-[12px]">JPG, PNG atau WebP · foto besar otomatis dikecilkan</span>
      </button>
      <button
        v-if="modelValue" type="button"
        class="absolute top-2 right-2 rounded-pill bg-white/90 border border-sand-line2 px-[11px] py-[5px] text-[12px] font-600 text-ink-2 hover:text-teal-700 shadow-sm disabled:opacity-50"
        :disabled="uploading" @click="input?.click()"
      >{{ uploading ? 'Mengunggah…' : 'Ganti' }}</button>
    </div>

    <p v-if="error" class="upload-err" role="alert">
      <i class="i-lucide-circle-alert text-[16px] shrink-0 mt-[1px]" aria-hidden="true" />
      <span class="flex-1">{{ error }}</span>
      <button type="button" class="upload-err-x" aria-label="Tutup pesan" @click="clearError"><i class="i-lucide-x text-[14px]" /></button>
    </p>
    <div v-else-if="modelValue" class="text-[12px] text-muted">Ganti foto: foto besar otomatis dikecilkan</div>

    <input
      :value="modelValue" class="field !py-[8px] !text-[12px] money" placeholder="https://… atau unggah di atas"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    >
    <div v-if="hint" class="text-[12px] text-muted leading-snug">{{ hint }}</div>

    <input ref="input" type="file" accept="image/*" class="hidden" @change="onPick">
  </div>
</template>
