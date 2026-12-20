<script setup lang="ts">
import { TERMS } from '~/utils/legal/terms'

definePageMeta({ public: true })
const { t, locale } = useI18n()
const doc = computed(() => TERMS[locale.value === 'en' ? 'en' : 'id'])
useHead({ title: () => doc.value.title + ' · Kelana' })
</script>

<template>
  <div class="flex-1 flex flex-col">
    <LegalPage :doc="doc" :other="{ to: '/privasi', label: t('legal.privacy') }" />
    <LayoutSiteFooter class="mt-auto" />
  </div>
</template>
