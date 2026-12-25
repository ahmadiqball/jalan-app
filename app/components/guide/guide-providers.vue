<script setup lang="ts">
import type { Provider, ProviderKind } from '#shared/utils/providers'
import { CONTACT_EMAIL } from '#shared/utils/legal'

/** The "Rental & open trip" tab: who rents vehicles and who runs open trips here. Laptops show both lists, phones one at a time. */
const props = defineProps<{ providers: Provider[]; destination: string }>()
const { t } = useI18n()

const rentals = computed(() => props.providers.filter((p) => p.kind === 'rental'))
const trips = computed(() => props.providers.filter((p) => p.kind === 'open_trip'))
const sections = computed(() => [
  { kind: 'rental' as ProviderKind, list: rentals.value, icon: 'i-lucide-motorbike', tab: t('app.kurasi.sewa.rentalCount', { n: rentals.value.length }), title: t('app.kurasi.sewa.rentalTitle'), sub: t('app.kurasi.sewa.rentalSub') },
  { kind: 'open_trip' as ProviderKind, list: trips.value, icon: 'i-lucide-ticket', tab: t('app.kurasi.sewa.tripCount', { n: trips.value.length }), title: t('app.kurasi.sewa.tripTitle', { name: props.destination }), sub: t('app.kurasi.sewa.tripSub') },
].filter((s) => s.list.length))
const picked = ref<ProviderKind>('rental')
const shown = computed(() => (sections.value.some((s) => s.kind === picked.value) ? picked.value : sections.value[0]?.kind))
const mail = computed(() => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t('app.kurasi.sewa.noteSubject', { name: props.destination }))}`)
</script>

<template>
  <div class="flex flex-col gap-[24px] md:gap-[48px]">
    <div v-if="sections.length > 1" class="gp-switch md:hidden" role="group" :aria-label="$t('app.kurasi.sewa.switch')">
      <button v-for="s in sections" :key="s.kind" type="button" :aria-pressed="shown === s.kind" @click="picked = s.kind">
        <i :class="s.icon" class="text-[17px]" aria-hidden="true" /> {{ s.tab }}
      </button>
    </div>

    <section v-for="s in sections" :key="s.kind" :aria-labelledby="`gp-${s.kind}`" class="flex-col gap-[16px] md:flex" :class="shown === s.kind ? 'flex' : 'hidden'">
      <div>
        <h2 :id="`gp-${s.kind}`" class="font-display text-[25px] md:text-[30px] font-700 leading-[1.15] tracking-[-.01em]">{{ s.title }}</h2>
        <p class="text-[15px] text-ink-2 leading-[1.5] mt-[5px] max-w-[62ch]">{{ s.sub }}</p>
      </div>
      <div class="gp-grid">
        <GuideProviderCard v-for="p in s.list" :key="p.id" :provider="p" />
      </div>
    </section>

    <aside class="gp-note">
      <b>{{ $t('app.kurasi.sewa.noteTitle') }}</b> {{ $t('app.kurasi.sewa.noteBody') }} <a :href="mail" class="gp-mail">{{ $t('app.kurasi.sewa.noteLink') }}</a>
    </aside>
  </div>
</template>

<style scoped>
.gp-switch { display: flex; gap: 4px; padding: 4px; background: #fff; border: 1px solid #DAD9D0; border-radius: 15px; }
@media (min-width: 768px) { .gp-switch { display: none; } }
.gp-switch button { flex: 1; display: flex; align-items: center; justify-content: center; gap: 7px; min-height: 46px; border-radius: 11px; font-size: 14px; font-weight: 700; color: #33474C; white-space: nowrap; transition: background .15s; }
.gp-switch button[aria-pressed='true'] { background: #0E6E76; color: #fff; }
.gp-switch button:focus-visible { outline: 3px solid #0E6E76; outline-offset: 2px; }
.gp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 20px; }
.gp-note { background: #FFE9A8; border-radius: 2px 2px 14px 2px; padding: 16px 18px; font-size: 14px; line-height: 1.55; color: #10262B; }
.gp-mail { font-weight: 700; color: #0A4F55; text-decoration: underline; text-underline-offset: 3px; }
.gp-mail:hover { color: #10262B; }
@media (prefers-reduced-motion: reduce) { .gp-switch button { transition: none; } }
</style>
