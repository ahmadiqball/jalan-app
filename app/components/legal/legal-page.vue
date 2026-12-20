<script setup lang="ts">
import { CONTACT_EMAIL, POLICY_VERSION } from '#shared/utils/legal'
import type { LegalDoc } from '~/utils/legal/types'

/**
 * Terms and Privacy share this layout: the Panduan's docs look with a sticky
 * side menu of sections (a fold-out "Daftar isi" on phones), the effective date,
 * and a link to the other document. `{email}` in the text becomes a mail link.
 */
const props = defineProps<{ doc: LegalDoc; other: { to: string; label: string } }>()
const { t, locale } = useI18n()
const localePath = useLocalePath()

const effective = computed(() => new Date(POLICY_VERSION + 'T00:00:00Z').toLocaleDateString(locale.value === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))
/** "{email}" splits a paragraph into text and mail-link pieces. */
const parts = (s: string) => s.split('{email}')

/* scroll spy: the last section heading that has passed under the top bar */
const active = ref(props.doc.sections[0]?.id || '')
let heads: HTMLElement[] = []
function spy() {
  let cur = heads[0]?.id || ''
  for (const h of heads) {
    if (h.getBoundingClientRect().top < 140) cur = h.id
    else break
  }
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 && heads.length) cur = heads[heads.length - 1]!.id
  active.value = cur
}
onMounted(() => {
  heads = [...document.querySelectorAll<HTMLElement>('.legal [data-spy]')]
  spy()
  window.addEventListener('scroll', spy, { passive: true })
})
onBeforeUnmount(() => window.removeEventListener('scroll', spy))

const phoneToc = ref<HTMLDetailsElement | null>(null)
const closePhoneToc = () => { if (phoneToc.value) phoneToc.value.open = false }
</script>

<template>
  <div class="flex-1 w-full max-w-[1160px] mx-auto p-[30px_16px_80px] md:p-[34px_32px_96px]">
    <header class="app-sky pb-6">
      <h1 class="font-display text-[32px] sm:text-[42px] font-700 leading-[1.08] tracking-[-.02em]">{{ doc.title }}</h1>
      <p class="text-[14px] font-700 text-ink-2 mt-2">{{ t('legal.effective', { date: effective }) }}</p>
    </header>

    <div class="legal-grid">
      <nav class="legal-nav" :aria-label="t('guide.toc')">
        <p class="legal-nav-h">{{ t('guide.toc') }}</p>
        <ol>
          <li v-for="s in doc.sections" :key="s.id">
            <a :href="`#${s.id}`" :class="{ on: active === s.id }" :aria-current="active === s.id ? 'location' : undefined">{{ s.title }}</a>
          </li>
        </ol>
        <NuxtLink :to="localePath(other.to)" class="legal-other"><i class="i-lucide-file-text text-[16px]" aria-hidden="true" />{{ other.label }}</NuxtLink>
      </nav>

      <article class="legal">
        <details ref="phoneToc" class="legal-toc-phone">
          <summary><i class="i-lucide-list text-[17px]" aria-hidden="true" /> {{ t('guide.toc') }} <i class="i-lucide-chevron-down ml-auto text-[17px] legal-chev" aria-hidden="true" /></summary>
          <ol>
            <li v-for="s in doc.sections" :key="s.id"><a :href="`#${s.id}`" @click="closePhoneToc">{{ s.title }}</a></li>
          </ol>
        </details>

        <p class="legal-intro">{{ doc.intro }}</p>

        <section v-for="s in doc.sections" :key="s.id" :aria-labelledby="s.id">
          <h2 :id="s.id" data-spy>{{ s.title }}</h2>
          <template v-for="(b, i) in s.body" :key="i">
            <p v-if="typeof b === 'string'">
              <template v-for="(piece, j) in parts(b)" :key="j"><a v-if="j > 0" :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>{{ piece }}</template>
            </p>
            <ul v-else class="legal-list">
              <li v-for="(item, j) in b.list" :key="j">
                <template v-for="(piece, k) in parts(item)" :key="k"><a v-if="k > 0" :href="`mailto:${CONTACT_EMAIL}`">{{ CONTACT_EMAIL }}</a>{{ piece }}</template>
              </li>
            </ul>
          </template>
        </section>

        <p class="legal-foot">
          <NuxtLink :to="localePath(other.to)">{{ other.label }}</NuxtLink>
          <span aria-hidden="true">·</span>
          <NuxtLink :to="localePath('/panduan')">{{ t('guide.title') }}</NuxtLink>
        </p>
      </article>
    </div>
  </div>
</template>

<style scoped>
.legal-grid { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 48px; align-items: start; }

.legal-nav { position: sticky; top: 92px; max-height: calc(100vh - 110px); overflow-y: auto; padding: 4px 4px 16px 0; }
.legal-nav-h { font-size: 12px; font-weight: 800; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); margin: 0 0 8px 12px; }
.legal-nav ol { display: flex; flex-direction: column; gap: 1px; }
.legal-nav ol a { display: block; padding: 6px 12px; border-radius: 0 8px 8px 0; border-left: 2px solid transparent; font-size: 14px; color: var(--ink-2); text-decoration: none; line-height: 1.35; }
.legal-nav ol a:hover { background: rgba(16, 38, 43, .05); }
.legal-nav ol a.on { color: #0E6E76; font-weight: 700; border-left-color: #0E6E76; }
.legal-other { display: flex; align-items: center; gap: 8px; margin: 16px 0 0 12px; padding-top: 14px; border-top: 1px solid var(--sand-line-2); font-size: 14px; font-weight: 700; color: #0E6E76; text-decoration: none; }
.legal-other:hover { text-decoration: underline; text-underline-offset: 3px; }
.legal-nav a:focus-visible, .legal a:focus-visible, .legal-toc-phone summary:focus-visible { outline: 2px solid #0E6E76; outline-offset: 2px; }

.legal { max-width: 720px; min-width: 0; font-size: 15.5px; line-height: 1.7; color: var(--ink-2); }
.legal-intro { font-size: 17px; line-height: 1.65; color: var(--ink); margin: 0 0 8px; }
.legal section { margin-top: 36px; padding-top: 30px; border-top: 1px solid var(--sand-line-2); }
.legal h2 { font-family: var(--font-display, inherit); font-size: clamp(22px, 3vw, 26px); font-weight: 700; letter-spacing: -.01em; color: var(--ink); line-height: 1.25; margin-bottom: 10px; scroll-margin-top: 96px; }
.legal p { margin: 0 0 10px; }
.legal a:not([class]) { color: #0E6E76; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere; }
.legal-list { display: flex; flex-direction: column; gap: 8px; margin: 4px 0 14px; padding-left: 20px; list-style: disc; }
.legal-list li::marker { color: #0E6E76; }
.legal-foot { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 40px !important; padding-top: 20px; border-top: 1px solid var(--sand-line-2); font-size: 14.5px; }

.legal-toc-phone { display: none; }
@media (max-width: 900px) {
  .legal-grid { grid-template-columns: 1fr; gap: 0; }
  .legal-nav { display: none; }
  .legal-toc-phone { display: block; margin-bottom: 24px; background: #fff; border: 1px solid var(--sand-line-2); border-radius: 12px; }
  .legal-toc-phone summary { display: flex; align-items: center; gap: 8px; padding: 12px 14px; font-size: 15px; font-weight: 700; color: var(--ink); cursor: pointer; list-style: none; border-radius: 12px; }
  .legal-toc-phone summary::-webkit-details-marker { display: none; }
  .legal-toc-phone[open] .legal-chev { rotate: 180deg; }
  .legal-toc-phone > ol { padding: 6px 16px 12px; display: flex; flex-direction: column; border-top: 1px solid var(--sand-line); }
  .legal-toc-phone a { display: block; padding: 6px 0; color: var(--ink); text-decoration: none; font-size: 14.5px; }
}
</style>
