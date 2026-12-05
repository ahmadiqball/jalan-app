import { defineConfig, presetWind3, presetIcons, presetTypography } from 'unocss'

// Touch screens fake :hover on tap and leave it stuck until the next tap
// elsewhere. Every hover style (utilities, group-hover, shortcuts, md:hover)
// only applies where the primary pointer can really hover. Touch gets press
// feedback through active: instead.
const HOVER_GATE = '@media (hover: hover) and (pointer: fine)'

export default defineConfig({
  postprocess: [
    (util) => {
      if (util.selector?.includes(':hover')) util.parent = util.parent ? `${util.parent} $$ ${HOVER_GATE}` : HOVER_GATE
    },
  ],
  presets: [
    presetWind3(),
    presetIcons({
      // Explicit loaders: the auto node-loader fails to resolve @iconify-json/*
      // in this checkout ("failed to load icon"), which left every icon blank.
      collections: {
        'lucide': () => import('@iconify-json/lucide').then(m => m.icons),
        'circle-flags': () => import('@iconify-json/circle-flags').then(m => m.icons),
      },
      scale: 1.1,
      extraProperties: { display: 'inline-block', 'vertical-align': 'middle' },
    }),
    presetTypography(),
  ],
  // Icons chosen at runtime (category icons in CAT_ICON + the icon picker's
  // ICON_CHOICES) live in .ts files UnoCSS doesn't scan, so their classes must
  // be pre-generated here. Keep in sync with ICON_CHOICES in utils/categories.ts.
  // also read the .ts files that name icons (trip tabs, place types, route legs), so new ones can't go missing
  content: {
    pipeline: {
      include: [/\.(vue|svelte|[jt]sx|mdx?|astro|elm|php|phtml|html)($|\?)/, /app\/(utils|composables)\/.*\.ts($|\?)/, /shared\/.*\.ts($|\?)/],
    },
  },
  safelist: [
    'i-lucide-utensils', 'i-lucide-coffee', 'i-lucide-bus', 'i-lucide-car',
    'i-lucide-plane', 'i-lucide-ticket', 'i-lucide-bed-double', 'i-lucide-map-pin',
    'i-lucide-shopping-bag', 'i-lucide-gift', 'i-lucide-camera', 'i-lucide-waves',
    'i-lucide-mountain', 'i-lucide-sun', 'i-lucide-wine', 'i-lucide-ellipsis',
  ],
  theme: {
    colors: {
      // primary action = terracotta (HTML source of truth, not teal)
      // #B8521F keeps white button text at 4.9:1 (WCAG AA); #C85A28 was 4.25:1
      primary: { DEFAULT: '#B8521F', hover: '#9A4318' },
      ink: { DEFAULT: '#10262B', 2: '#33474C' },
      muted: '#566669',
      teal: {
        700: '#0A4F55',
        600: '#0E6E76',
        100: '#DEEEEC',
        deep: '#CFE3E1',
        // nested so `teal-soft2` resolves: Uno reads it as soft → 2
        soft: { DEFAULT: '#C8E2DE', 2: '#8FC2BE' },
      },
      paper: '#FBFAF5',
      // nested so `sand-line2` / `sand-line3` resolve (flat `line2` keys never matched)
      sand: { 100: '#F1EEE1', line: { DEFAULT: '#EDE9DA', 2: '#E4DECB', 3: '#D8D0BB' } },
      warn: { bg: '#FCE3D3', fg: { DEFAULT: '#C85A28', 2: '#8A6314' } },
      brand: { orange: '#F0713A', green: '#2F6B54', amber: '#D98F3B' },
      peach: { bg: '#F6E2CE', fg: '#9C4718' },
      // landing accents: sun yellow and coral (ink text on both for contrast)
      sun: '#F6C453',
      coral: '#F0713A',
    },
    fontFamily: {
      sans: "'Plus Jakarta Sans', system-ui, sans-serif",
      display: "'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif",
    },
    borderRadius: {
      cb: '6px',
      xs: '11px',
      banner: '12px',
      field: '12px',
      btn: '12px',
      card: '14px',
      lg2: '20px',
      xl2: '22px',
      hero: '18px',
      pill: '999px',
    },
    boxShadow: {
      card: '0 18px 40px -28px rgba(16,38,43,.3)',
      lift: '0 24px 44px -32px rgba(16,38,43,.55)',
      drop: '0 22px 40px -22px rgba(16,38,43,.28)',
      drawer: '-20px 0 60px -20px rgba(16,38,43,.4)',
      sheet: '-30px 0 70px -30px rgba(16,38,43,.5)',
      avatar: '0 12px 24px -14px rgba(16,38,43,.35)',
    },
  },
  shortcuts: {
    // typography helpers
    'font-display': 'font-display tracking-[-.02em]',
    'money': 'tabular-nums whitespace-nowrap',
    'eyebrow': 'text-[12px] font-700 text-muted',

    // surfaces
    // one object = one card, with no drop shadow; trip-tab sections use `flat` instead
    'card': 'bg-white border border-sand-line rounded-card',
    'flat': 'border-t border-sand-line2 pt-5',
    'field': 'w-full border border-sand-line2 bg-white rounded-field px-[14px] py-[12px] text-[14px] text-ink placeholder-muted outline-none',

    // buttons
    // press feedback on pointer-down (active:), so taps feel instant on touch
    'btn': 'inline-flex items-center justify-center gap-2 rounded-btn font-700 cursor-pointer select-none transition-[color,background-color,border-color,transform] duration-150 ease-out active:scale-[.97]',
    'btn-primary': 'btn bg-primary text-white px-[22px] py-[13px] text-[14px] hover:bg-primary-hover',
    'btn-teal': 'btn bg-teal-600 text-white px-[22px] py-[13px] text-[14px] hover:bg-teal-700',
    'btn-ghost': 'btn bg-white border border-sand-line2 text-ink-2 px-[20px] py-[12px] text-[14px] hover:border-sand-line3',

    // chips / pills
    'chip': 'inline-flex items-center gap-2 rounded-pill px-[15px] py-[9px] text-[13px] font-600 cursor-pointer select-none transition-[color,background-color,border-color,transform] duration-150 ease-out active:scale-[.97]',
    'chip-active': 'chip bg-teal-100 text-teal-700',
    'chip-idle': 'chip bg-transparent text-ink-2 border border-sand-line hover:bg-sand-100',
    'status-live': 'inline-flex items-center rounded-pill bg-teal-100 text-teal-700 px-[10px] py-1 text-[12px] font-600',
    'status-plan': 'inline-flex items-center rounded-pill bg-sand-100 text-ink-2 px-[10px] py-1 text-[12px] font-600',
    'status-draft': 'inline-flex items-center rounded-pill bg-sand-100 text-muted px-[10px] py-1 text-[12px] font-600',
  },
})
