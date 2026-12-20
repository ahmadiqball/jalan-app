<script setup lang="ts">
import { PRIVACY } from '~/utils/legal/privacy'

definePageMeta({ public: true })
const { t, locale } = useI18n()
const doc = computed(() => PRIVACY[locale.value === 'en' ? 'en' : 'id'])
useHead({ title: () => doc.value.title + ' · Kelana' })
</script>

<template>
  <div class="flex-1 flex flex-col">
    <LegalPage :doc="doc" :other="{ to: '/syarat', label: t('legal.terms') }" />
    <LayoutSiteFooter class="mt-auto" />
  </div>
</template>
