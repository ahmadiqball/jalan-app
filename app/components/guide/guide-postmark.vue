<script setup lang="ts">
/** A round postmark with wavy cancel lines; `top` big in the ring, `lines` small under it. */
defineProps<{ top: string; lines?: string[] }>()
</script>

<template>
  <svg class="postmark" viewBox="0 0 170 120" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="2.6">
      <circle cx="58" cy="60" r="50" />
      <circle cx="58" cy="60" r="41" stroke-width="1.4" />
      <path d="M114 38c9-7 16 7 25 0s16 7 25 0M114 60c9-7 16 7 25 0s16 7 25 0M114 82c9-7 16 7 25 0s16 7 25 0" />
    </g>
    <text x="58" :y="lines?.length ? 55 : 64" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-weight="800" :font-size="top.length > 9 ? 11 : 14" :textLength="top.length > 9 ? 62 : undefined" lengthAdjust="spacingAndGlyphs" fill="currentColor" letter-spacing="1.2">{{ top.toUpperCase() }}</text>
    <text v-for="(l, i) in lines || []" :key="i" x="58" :y="72 + i * 14" text-anchor="middle" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-weight="700" font-size="9.5" :textLength="l.length > 13 ? 66 : undefined" lengthAdjust="spacingAndGlyphs" fill="currentColor">{{ l.toUpperCase() }}</text>
  </svg>
</template>
