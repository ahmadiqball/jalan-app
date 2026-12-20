<script setup lang="ts">
import { CONTACT_EMAIL } from '#shared/utils/legal'

/**
 * Site footer for the public pages (landing, Tentang, Panduan, Syarat, Privasi):
 * the brand with a contact line, three short link columns, and a bottom line.
 * The landing's section jumps stay in its top menu, not here.
 */
const localePath = useLocalePath()
const session = useSessionStore()
const year = 2026

const cols = computed(() => [
  { key: 'kelana', links: [
    { to: '/tentang', label: 'about.nav' },
    { to: '/langganan', label: 'landing.nav.pricing' },
    { to: '/panduan', label: 'guide.help' },
  ] },
  { key: 'explore', links: [
    { to: '/kurasi', label: 'landing.nav.guides' },
    { to: '/rute', label: 'footer.routes' },
    { to: session.authed ? '/beranda' : '/masuk', label: 'landing.footer.openApp' },
  ] },
  { key: 'legal', links: [
    { to: '/syarat', label: 'legal.terms' },
    { to: '/privasi', label: 'legal.privacy' },
  ] },
])
</script>

<template>
  <footer class="site-foot">
    <div class="site-foot-in">
      <div class="site-foot-brand">
        <CoreLogo :size="28" :text-size="17" variant="light" :weight="800" />
        <p class="mt-3 text-[14px] leading-[1.55] text-teal-soft2 max-w-[260px]">{{ $t('footer.tagline') }}</p>
        <a :href="`mailto:${CONTACT_EMAIL}`" class="site-foot-mail"><i class="i-lucide-mail text-[15px]" aria-hidden="true" />{{ CONTACT_EMAIL }}</a>
      </div>
      <nav v-for="c in cols" :key="c.key" class="site-foot-col" :aria-labelledby="`foot-${c.key}`">
        <p :id="`foot-${c.key}`" class="site-foot-h">{{ $t(`footer.${c.key}`) }}</p>
        <ul>
          <li v-for="l in c.links" :key="l.to"><NuxtLink :to="localePath(l.to)">{{ $t(l.label) }}</NuxtLink></li>
        </ul>
      </nav>
    </div>
    <div class="site-foot-bottom">
      <span>© {{ year }} Kelana · bersamakelana.com</span>
    </div>
  </footer>
</template>

<style scoped>
.site-foot { background: #10262B; color: #CFE3E1; padding: 44px 24px 22px; }
.site-foot-in { max-width: 1200px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1.5fr) repeat(3, minmax(0, 1fr)); gap: 32px; }
.site-foot-mail { display: inline-flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 14px; color: #CFE3E1; text-decoration: none; overflow-wrap: anywhere; }
.site-foot-mail:hover { color: #fff; text-decoration: underline; text-underline-offset: 3px; }
.site-foot-h { font-size: 12px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: #F6C453; margin-bottom: 12px; }
.site-foot-col ul { display: flex; flex-direction: column; gap: 9px; }
.site-foot-col a { font-size: 14.5px; color: #CFE3E1; text-decoration: none; }
.site-foot-col a:hover { color: #fff; text-decoration: underline; text-underline-offset: 3px; }
.site-foot a:focus-visible { outline: 2px solid #F6C453; outline-offset: 3px; border-radius: 4px; }
.site-foot-bottom { max-width: 1200px; margin: 36px auto 0; padding-top: 18px; border-top: 1px solid rgba(207, 227, 225, .16); display: flex; justify-content: space-between; gap: 8px 20px; flex-wrap: wrap; font-size: 13px; color: #9DBDBA; }
@media (max-width: 860px) {
  .site-foot-in { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .site-foot-brand { grid-column: 1 / -1; }
}
@media (max-width: 520px) {
  .site-foot { padding: 36px 20px 20px; }
  .site-foot-in { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 20px; }
}
</style>
