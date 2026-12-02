<script setup lang="ts">
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo'
import type { GeoPermissibleObjects } from 'd3-geo'
import { JOURNEY } from '~/utils/journey'

/**
 * The landing hero's globe: it turns from the far side of the world to
 * Indonesia, zooms in, and draws the sample trip leg by leg, popping a photo
 * at each stop. Emits how far along the route it is, so the page's counters
 * follow it. Canvas (not SVG) so the spin stays smooth on phones.
 */
const emit = defineEmits<{ progress: [t: number] }>()
const { locale } = useI18n()

const stage = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const ready = ref(false)
const current = ref(-1)
const reached = ref(-1)
const pos = ref<{ x: number; y: number; vis: boolean }[]>(JOURNEY.map(() => ({ x: 0, y: 0, vis: false })))

let world: { land: GeoPermissibleObjects; indonesia: GeoPermissibleObjects } | null = null
let nusantara: GeoPermissibleObjects | null = null
let raf = 0
let W = 0, H = 0, dpr = 1
const view = { rot: [40, -20] as [number, number], scale: 0.42, t: -1, cx: 0.5, cy: 0.5 }
const FAR = { rot: [40, -20] as [number, number], scale: 0.42, cx: 0.5, cy: 0.5 }
// satellite framing: the globe's centre sits low and right, so the horizon curves
// across the top-left and the islands lie between it and the middle
const NEAR = { rot: [-124, 30] as [number, number], scale: 1.08, cx: 0.66, cy: 0.98 }
const reduced = import.meta.client && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// each leg as points along the great circle, for drawing part of it
const legs = JOURNEY.slice(1).map((s, i) => {
  const ip = geoInterpolate(JOURNEY[i]!.at, s.at)
  return Array.from({ length: 49 }, (_, k) => ip(k / 48))
})

function resize() {
  const el = stage.value, c = canvas.value
  if (!el || !c) return
  const r = el.getBoundingClientRect()
  dpr = Math.min(2, window.devicePixelRatio || 1)
  W = r.width; H = r.height
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr)
  draw()
}

function draw() {
  const c = canvas.value
  if (!c || !world) return
  const ctx = c.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const size = Math.min(W, H)
  const proj = geoOrthographic().clipAngle(90).scale(size * view.scale).translate([W * view.cx, H * view.cy]).rotate([view.rot[0], view.rot[1]])
  const path = geoPath(proj, ctx)
  const R = proj.scale(), cx = W * view.cx, cy = H * view.cy

  // a few stars, then the atmosphere and the lit sphere
  ctx.fillStyle = 'rgba(220,240,236,.5)'
  for (const [x, y, r] of STARS) { ctx.beginPath(); ctx.arc(x * W, y * H, r, 0, Math.PI * 2); ctx.fill() }
  const glow = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.18)
  glow.addColorStop(0, 'rgba(143,194,190,.35)'); glow.addColorStop(1, 'rgba(143,194,190,0)')
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.18, 0, Math.PI * 2); ctx.fill()
  const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R)
  sea.addColorStop(0, '#1b6f77'); sea.addColorStop(1, '#073b40')
  ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = sea; ctx.fill()
  ctx.beginPath(); path(geoGraticule10()); ctx.strokeStyle = 'rgba(200,226,222,.08)'; ctx.lineWidth = 1; ctx.stroke()

  const near = view.scale > 0.9 && nusantara
  // coarse world while it spins, detailed islands once it's close
  ctx.beginPath(); path(near ? nusantara! : world.land); ctx.fillStyle = near ? '#3f9488' : '#2b7d74'; ctx.fill()
  if (!near) { ctx.beginPath(); path(world.indonesia); ctx.fillStyle = '#5fb3a3'; ctx.fill() }

  // the route so far, with a glowing head
  if (view.t >= 0) {
    const full = Math.floor(view.t), part = view.t - full
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    let head: [number, number] | null = null
    for (let L = 0; L < legs.length && L <= full; L++) {
      const pts = legs[L]!
      const n = L < full ? pts.length : Math.max(1, Math.round(part * (pts.length - 1)) + 1)
      const seg = pts.slice(0, n)
      ctx.beginPath(); path({ type: 'LineString', coordinates: seg }); ctx.strokeStyle = 'rgba(240,113,58,.28)'; ctx.lineWidth = 7; ctx.stroke()
      ctx.beginPath(); path({ type: 'LineString', coordinates: seg }); ctx.strokeStyle = '#f0713a'; ctx.lineWidth = 2.6; ctx.stroke()
      if (L === full || L === legs.length - 1) head = seg[seg.length - 1] as [number, number]
    }
    if (head && view.t < legs.length) {
      const p = proj(head)
      if (p) {
        const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], 14)
        g.addColorStop(0, 'rgba(255,214,170,.95)'); g.addColorStop(1, 'rgba(240,113,58,0)')
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], 14, 0, Math.PI * 2); ctx.fill()
      }
    }
  }

  // stop markers (drawn in the overlay so they can animate), positions for the overlay
  const centre: [number, number] = [-view.rot[0], -view.rot[1]]
  pos.value = JOURNEY.map((s) => {
    const p = proj(s.at)
    return { x: p ? p[0] : 0, y: p ? p[1] : 0, vis: !!p && geoDistance(s.at, centre) < Math.PI / 2 - 0.05 && view.scale > 0.9 }
  })
}

// fixed positions so the sky doesn't flicker between frames
const STARS: [number, number, number][] = Array.from({ length: 46 }, (_, i) => [((i * 73) % 100) / 100, ((i * 37 + 11) % 100) / 100, (i % 3) * 0.35 + 0.4])
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const easeLeg = (x: number) => 1 - Math.pow(1 - x, 2.2)

function play() {
  cancelAnimationFrame(raf)
  if (!world) return
  if (reduced) {
    view.rot = NEAR.rot; view.scale = NEAR.scale; view.cx = NEAR.cx; view.cy = NEAR.cy; view.t = legs.length
    current.value = JOURNEY.length - 1; reached.value = JOURNEY.length - 1
    draw(); emit('progress', legs.length); return
  }
  const t0 = performance.now(), FLY = 2700, LEG = 1250, PAUSE = 260
  view.t = -1; current.value = -1; reached.value = -1; emit('progress', 0)
  const frame = (now: number) => {
    const e = now - t0
    if (e < FLY) {
      const k = ease(e / FLY)
      view.rot = [FAR.rot[0] + (NEAR.rot[0] - FAR.rot[0]) * k, FAR.rot[1] + (NEAR.rot[1] - FAR.rot[1]) * k]
      view.scale = FAR.scale + (NEAR.scale - FAR.scale) * k
      view.cx = FAR.cx + (NEAR.cx - FAR.cx) * k; view.cy = FAR.cy + (NEAR.cy - FAR.cy) * k
      if (k > 0.92) { current.value = 0; reached.value = 0; view.t = 0 }
    } else {
      view.rot = NEAR.rot; view.scale = NEAR.scale; view.cx = NEAR.cx; view.cy = NEAR.cy
      // each leg eases in, then a short pause at the stop
      const r = (e - FLY) / (LEG + PAUSE)
      const leg = Math.floor(r), within = Math.min(1, ((e - FLY) - leg * (LEG + PAUSE)) / LEG)
      view.t = Math.min(legs.length, leg + easeLeg(within))
      reached.value = Math.min(JOURNEY.length - 1, Math.floor(view.t + 0.001))
      current.value = reached.value
      emit('progress', view.t)
      if (view.t >= legs.length) { draw(); return }
    }
    draw()
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
}

let io: IntersectionObserver | undefined
onMounted(async () => {
  try {
    const [w, n] = await Promise.all([$fetch<typeof world>('/geo/world.json'), $fetch<GeoPermissibleObjects>('/geo/nusantara.json')])
    world = w; nusantara = n; ready.value = true
  } catch { return }
  resize()
  window.addEventListener('resize', resize)
  // start when the globe is on screen, once
  io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { play(); io?.disconnect() } }, { threshold: 0.35 })
  if (stage.value) io.observe(stage.value)
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); io?.disconnect(); window.removeEventListener('resize', resize) })
defineExpose({ play })

// a passed stop's name only when the next pin isn't sitting on it
const roomy = (i: number) => {
  const a = pos.value[i], b = pos.value[i + 1]
  return !a || !b || Math.hypot(a.x - b.x, a.y - b.y) > 70
}
const stopLabel = (i: number) => JOURNEY[i]!.day[locale.value === 'en' ? 'en' : 'id']
</script>

<template>
  <div ref="stage" class="globe-stage relative w-full aspect-square overflow-hidden rounded-hero" role="img" :aria-label="$t('landing.journey.globeAria')">
    <canvas ref="canvas" class="absolute inset-0 w-full h-full" />
    <template v-for="(s, i) in JOURNEY" :key="s.key">
      <!-- pin -->
      <span
        v-if="pos[i]?.vis && i <= reached"
        class="globe-pin absolute"
        :class="{ 'is-current': i === current }"
        :style="{ left: pos[i]!.x - 7 + 'px', top: pos[i]!.y - 7 + 'px' }"
        aria-hidden="true"
      />
      <!-- label for places already passed, photo card for where we are -->
      <span
        v-if="pos[i]?.vis && i < reached && roomy(i)"
        class="globe-label absolute"
        :style="{ transform: `translate(${pos[i]!.x}px, ${pos[i]!.y}px)` }"
        aria-hidden="true"
      >{{ s.name }}</span>
      <Transition name="pop">
        <div
          v-if="pos[i]?.vis && i === current"
          class="globe-card absolute"
          :style="{ left: pos[i]!.x + 'px', top: pos[i]!.y + 'px' }"
          aria-hidden="true"
        >
          <img v-if="s.photo" :src="s.photo" alt="" class="w-full h-[78px] object-cover rounded-[10px]">
          <div class="px-1 pt-[6px] pb-[2px]">
            <div class="text-[12px] text-muted leading-none">{{ stopLabel(i) }}</div>
            <div class="text-[14px] font-700 text-ink leading-tight mt-[3px]">{{ s.name }}</div>
          </div>
        </div>
      </Transition>
    </template>
    <div v-if="!ready" class="absolute inset-0 grid place-items-center text-teal-soft text-[14px]">{{ $t('landing.journey.loading') }}</div>
    <button
      type="button"
      class="absolute right-4 bottom-4 rounded-pill bg-white/12 border border-white/25 text-white px-3 py-[6px] text-[12px] font-600 backdrop-blur-md transition-colors hover:bg-white/20"
      @click="play"
    >
      <i class="i-lucide-rotate-ccw text-[13px] align-[-2px]" aria-hidden="true" /> {{ $t('landing.journey.replay') }}
    </button>
  </div>
</template>

<style scoped>
.globe-stage {
  background: radial-gradient(120% 90% at 28% 18%, #0f5960 0%, #06343a 55%, #03262a 100%);
}
.globe-pin {
  width: 14px; height: 14px; border-radius: 50%;
  background: #fff; box-shadow: inset 0 0 0 4px #f0713a;
  animation: pin-in .45s cubic-bezier(.2, 1.6, .4, 1) both;
}
.globe-pin.is-current::after {
  content: ''; position: absolute; inset: -6px; border-radius: 50%;
  border: 2px solid rgba(240, 113, 58, .55); animation: ring 1.6s ease-out infinite;
}
.globe-label {
  left: 10px; top: -9px; white-space: nowrap; font-size: 11px; font-weight: 600; color: #e6f3f1;
  text-shadow: 0 1px 2px rgba(0, 0, 0, .5);
}
.globe-card {
  width: 128px; padding: 5px; border-radius: 14px; background: #fff;
  transform: translate(-50%, calc(-100% - 16px));
  box-shadow: 0 22px 36px -20px rgba(0, 0, 0, .7);
}
.globe-card::after {
  content: ''; position: absolute; left: 50%; bottom: -6px; width: 12px; height: 12px; background: #fff;
  transform: translateX(-50%) rotate(45deg); border-radius: 2px;
}
.pop-enter-active { transition: opacity .3s, transform .45s cubic-bezier(.2, 1.5, .4, 1); }
.pop-leave-active { transition: opacity .2s; }
.pop-enter-from { opacity: 0; transform: translate(-50%, calc(-100% - 4px)) scale(.7); }
.pop-leave-to { opacity: 0; }
@keyframes pin-in { from { transform: scale(0); } }
@keyframes ring { from { transform: scale(.6); opacity: 1; } to { transform: scale(1.8); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .globe-pin, .globe-pin.is-current::after { animation: none; }
}
</style>
