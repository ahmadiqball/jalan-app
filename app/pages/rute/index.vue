<script setup lang="ts">
definePageMeta({ public: true })
const { t } = useI18n()
useHead({ title: () => t('nav.templates') + ' · Kelana' })

const { templates } = useTemplatesList()
</script>

<template>
  <div class="flex-1 w-full max-w-[1400px] mx-auto p-[30px_20px_60px] md:p-[30px_32px_60px] flex flex-col gap-5 anim-rise">
    <div class="app-sky pb-2">
      <h1 class="font-display text-[32px] sm:text-[40px] font-700 tracking-[-.02em] leading-[1.1]">{{ $t('app.templates.pageTitle') }}</h1>
      <p class="text-[16px] text-ink-2 mt-[5px] max-w-[62ch]">
        {{ $t('app.templates.pageSub') }}
      </p>
    </div>
    <!-- the routes as taped polaroids on the map paper -->
    <div class="grid gap-x-7 gap-y-10 pt-4" style="grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr))">
      <RoutePolaroid v-for="(tp, i) in templates" :key="tp.id" :route="tp" :index="i" />
      <div v-if="!templates.length" class="text-muted text-[14px]">{{ $t('app.templates.empty') }}</div>
    </div>
  </div>
</template>
