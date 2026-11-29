<script setup lang="ts">
import type { PackRecItem } from '~/types/content'
import { CATEGORIES } from '~/types/domain'
import { MATS } from '~/utils/motifs'
import { mergeSheet, readSheet, packTemplateCsv, toCsv } from '~/utils/pack-sheet'

/**
 * Bring the Barang catalog in from a spreadsheet: paste the cells straight from
 * Google Sheets / Excel, or pick a .csv. Shows every row before anything
 * changes (new / updated / skipped, with the reason), then applies and saves.
 */
const props = defineProps<{ recs: PackRecItem[]; groups: string[] }>()
const emit = defineEmits<{ apply: [recs: PackRecItem[]] }>()
const open = defineModel<boolean>('open', { required: true })

const text = ref('')
const fileName = ref('')
const mode = ref<'gabung' | 'ganti'>('gabung')
watch(open, (o) => { if (o) { text.value = ''; fileName.value = ''; mode.value = 'gabung' } })

const result = computed(() => (text.value.trim()
  ? readSheet(text.value, { existing: props.recs, mats: Object.keys(MATS), cats: [...CATEGORIES], groups: props.groups })
  : null))
const ok = computed(() => result.value?.rows.filter((r) => r.item) || [])
const counts = computed(() => ({
  fresh: ok.value.filter((r) => !r.match).length,
  updated: ok.value.filter((r) => r.match).length,
  skipped: (result.value?.rows.length || 0) - ok.value.length,
}))
// "ganti" drops catalog items that aren't in the sheet: say how many
const dropped = computed(() => {
  if (mode.value !== 'ganti') return 0
  const kept = new Set(ok.value.map((r) => r.match).filter(Boolean))
  return props.recs.filter((r) => !kept.has(r.id)).length
})

async function pickFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  fileName.value = f.name
  text.value = await f.text()
}
function download(name: string, csv: string) {
  // BOM so Excel opens Indonesian characters correctly
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function apply() {
  if (!result.value || !ok.value.length) return
  emit('apply', mergeSheet(props.recs, result.value.rows, mode.value))
  open.value = false
}
</script>

<template>
  <CoreDialog v-model:open="open" side="center" :width="720" title="Impor daftar barang">
    <div class="flex flex-col gap-4">
      <!-- 1. where the sheet comes from -->
      <ol class="text-[13px] text-ink-2 leading-[1.6] list-decimal pl-5">
        <li>Isi di Google Sheets atau Excel. Baris pertama judul kolom: <span class="font-600">barang, grup, wajib, bersama, daftar_awal, jenis_trip, aktivitas, link, produk</span>.</li>
        <li>Blok semua sel termasuk judulnya, salin, lalu tempel di bawah. Atau pilih file CSV.</li>
      </ol>
      <div class="flex flex-wrap gap-2">
        <CoreButton variant="ghost" class="!min-h-10 !px-3 !py-2 !text-[13px]" @click="download('contoh-daftar-barang.csv', packTemplateCsv())">
          <i class="i-lucide-file-down text-[15px]" aria-hidden="true" /> Unduh contoh
        </CoreButton>
        <CoreButton v-if="recs.length" variant="ghost" class="!min-h-10 !px-3 !py-2 !text-[13px]" @click="download('daftar-barang-kelana.csv', toCsv(recs))">
          <i class="i-lucide-download text-[15px]" aria-hidden="true" /> Unduh daftar sekarang ({{ recs.length }})
        </CoreButton>
        <label class="inline-flex items-center gap-2 min-h-10 px-3 rounded-pill border border-sand-line2 text-[13px] font-600 text-ink-2 cursor-pointer transition-colors hover:border-teal-600 focus-within:ring-2 focus-within:ring-teal-600">
          <i class="i-lucide-upload text-[15px]" aria-hidden="true" /> {{ fileName || 'Pilih file CSV' }}
          <input type="file" accept=".csv,.tsv,.txt,text/csv" class="sr-only" @change="pickFile">
        </label>
      </div>
      <label class="flex flex-col gap-2">
        <span class="text-[13px] font-600 text-ink-2">Tempel dari spreadsheet</span>
        <textarea
          v-model="text"
          rows="6"
          class="field font-mono text-[12.5px] leading-[1.5] whitespace-pre overflow-x-auto"
          placeholder="barang&#9;grup&#9;wajib&#9;link&#10;Powerbank 10.000 mAh&#9;Elektronik&#9;&#9;https://s.shopee.co.id/…"
          spellcheck="false"
        />
      </label>

      <!-- 2. what it will do -->
      <template v-if="result">
        <p v-for="f in result.fatal" :key="f" class="text-[13px] text-warn-fg font-600" role="alert">{{ f }}</p>
        <template v-if="result.rows.length">
          <div class="flex flex-wrap gap-2 text-[13px] font-600" role="status">
            <span class="rounded-pill bg-teal-100 text-teal-700 px-3 py-1">{{ counts.fresh }} baru</span>
            <span class="rounded-pill bg-sand-100 text-ink px-3 py-1">{{ counts.updated }} diperbarui</span>
            <span v-if="counts.skipped" class="rounded-pill bg-warn-bg text-ink px-3 py-1">{{ counts.skipped }} dilewati</span>
          </div>
          <div class="card overflow-x-auto max-h-[38dvh] overflow-y-auto">
            <table class="w-full min-w-[560px] text-[13px]">
              <thead class="sticky top-0 bg-white">
                <tr class="text-left text-[12px] text-muted border-b border-sand-line">
                  <th class="font-600 px-3 py-2 w-[52px]">Baris</th>
                  <th class="font-600 px-3 py-2">Barang</th>
                  <th class="font-600 px-3 py-2">Keterangan</th>
                  <th class="font-600 px-3 py-2 w-[110px]">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in result.rows" :key="r.line" class="border-b border-sand-100 last:border-0 align-top">
                  <td class="px-3 py-2 text-muted money">{{ r.line }}</td>
                  <td class="px-3 py-2">
                    <div class="font-600" :class="r.item ? '' : 'text-muted'">{{ r.label || '(tanpa nama)' }}</div>
                    <div v-if="r.item" class="text-[12px] text-muted mt-[2px]">
                      {{ r.item.groups[0] }}<template v-if="r.item.starter"> · daftar awal</template><template v-if="r.item.shared"> · bersama</template><template v-if="r.item.req"> · wajib</template><template v-if="r.item.url"> · ada link</template>
                    </div>
                  </td>
                  <td class="px-3 py-2">
                    <div v-for="m in r.errors" :key="m" class="text-warn-fg font-600">{{ m }}</div>
                    <div v-for="m in r.warnings" :key="m" class="text-ink-2">{{ m }}</div>
                  </td>
                  <td class="px-3 py-2">
                    <span v-if="!r.item" class="text-warn-fg font-600">Dilewati</span>
                    <span v-else-if="r.match" class="text-ink-2 font-600">Diperbarui</span>
                    <span v-else class="text-teal-700 font-600">Baru</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <fieldset class="flex flex-col gap-2">
            <legend class="text-[13px] font-600 text-ink-2 mb-1">Cara menerapkan</legend>
            <label class="flex items-start gap-3 cursor-pointer text-[14px]">
              <input v-model="mode" type="radio" value="gabung" class="mt-1 accent-[var(--teal-600)]">
              <span>Gabungkan<span class="block text-[12px] text-muted">Yang namanya sama diperbarui, yang baru ditambahkan, sisanya tetap.</span></span>
            </label>
            <label class="flex items-start gap-3 cursor-pointer text-[14px]">
              <input v-model="mode" type="radio" value="ganti" class="mt-1 accent-[var(--teal-600)]">
              <span>Ganti semua<span class="block text-[12px] text-muted">Katalog jadi persis isi sheet ini.</span></span>
            </label>
            <p v-if="dropped" class="text-[13px] text-warn-fg font-600" role="alert">{{ dropped }} barang di katalog sekarang akan terhapus karena tidak ada di sheet.</p>
          </fieldset>
        </template>
      </template>
    </div>
    <template #footer>
      <div class="flex justify-end gap-3">
        <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="open = false">Batal</CoreButton>
        <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" :disabled="!ok.length" @click="apply">
          Terapkan &amp; simpan ({{ ok.length }})
        </CoreButton>
      </div>
    </template>
  </CoreDialog>
</template>
