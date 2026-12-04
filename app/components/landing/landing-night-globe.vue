<script setup lang="ts">
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo'
import type { GeoPermissibleObjects } from 'd3-geo'
import { JOURNEY } from '~/utils/journey'

/**
 * The night globe behind the landing hero. Scroll drives it (`progress` 0..1):
 * first it turns from the far side of the world to Indonesia, then the sample
 * trip draws itself stop by stop. Scrolling back rewinds it. Canvas, so it
 * stays smooth on phones; the photo cards are a DOM overlay.
 */
const props = defineProps<{ progress: number }>()
const emit = defineEmits<{ at: [t: number] }>()
const { locale } = useI18n()

const stage = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const ready = ref(false)
const current = ref(-1)
const pos = ref(JOURNEY.map(() => ({ x: 0, y: 0, vis: false })))

let world: { land: GeoPermissibleObjects; indonesia: GeoPermissibleObjects } | null = null
let nusantara: GeoPermissibleObjects | null = null
let W = 0, H = 0, dpr = 1
// far: the whole planet, small and centred; near: a satellite view with the horizon across the top
const FAR = { rot: [20, -18], scale: 0.36, cx: 0.5, cy: 0.56 }
const NEAR = { rot: [-120, 22], scale: 1.2, cx: 0.58, cy: 1.02 }
const FLY_END = 0.42 // share of the scroll spent flying in; the rest draws the route
const legs = JOURNEY.slice(1).map((s, i) => {
  const ip = geoInterpolate(JOURNEY[i]!.at, s.at)
  return Array.from({ length: 49 }, (_, k) => ip(k / 48))
})
const STARS: [number, number, number][] = Array.from({ length: 120 }, (_, i) => [((i * 97) % 997) / 997, ((i * 61 + 17) % 991) / 991, ((i * 7) % 5) * 0.22 + 0.35])
const smooth = (x: number) => x * x * (3 - 2 * x)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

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
  const p = Math.max(0, Math.min(1, props.progress))
  const k = smooth(Math.min(1, p / FLY_END))
  const t = p <= FLY_END ? -1 : ((p - FLY_END) / (1 - FLY_END)) * legs.length
  const rot: [number, number] = [lerp(FAR.rot[0]!, NEAR.rot[0]!, k), lerp(FAR.rot[1]!, NEAR.rot[1]!, k)]
  const scale = lerp(FAR.scale, NEAR.scale, k), cx = W * lerp(FAR.cx, NEAR.cx, k), cy = H * lerp(FAR.cy, NEAR.cy, k)
  const size = Math.min(W, H) * (W < 640 ? 1.25 : 1)

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)
  for (const [x, y, r] of STARS) { ctx.globalAlpha = 0.25 + r * 0.6; ctx.fillStyle = '#dfe9ff'; ctx.beginPath(); ctx.arc(x * W, y * H, r, 0, Math.PI * 2); ctx.fill() }
  ctx.globalAlpha = 1

  const proj = geoOrthographic().clipAngle(90).scale(size * scale).translate([cx, cy]).rotate(rot)
  const path = geoPath(proj, ctx)
  const R = proj.scale()
  // atmosphere, then the night side of the planet
  const glow = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.22)
  glow.addColorStop(0, 'rgba(62,224,207,.32)'); glow.addColorStop(0.45, 'rgba(62,140,224,.12)'); glow.addColorStop(1, 'rgba(62,140,224,0)')
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2); ctx.fill()
  const sea = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.5, R * 0.05, cx, cy, R)
  sea.addColorStop(0, '#16325a'); sea.addColorStop(1, '#070d1c')
  ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = sea; ctx.fill()
  ctx.beginPath(); path(geoGraticule10()); ctx.strokeStyle = 'rgba(150,190,255,.07)'; ctx.lineWidth = 1; ctx.stroke()
  const near = k > 0.6 && nusantara
  ctx.beginPath(); path(near ? nusantara! : world.land); ctx.fillStyle = near ? '#22406a' : '#1c3357'; ctx.fill()
  ctx.beginPath(); path(world.indonesia); ctx.fillStyle = k > 0.3 ? `rgba(62,224,207,${0.08 + 0.2 * k})` : '#27507e'; ctx.fill()

  // the route in sunset colours, with a bright head
  if (t >= 0) {
    const grad = ctx.createLinearGradient(proj(JOURNEY[0]!.at)![0], 0, proj(JOURNEY[JOURNEY.length - 1]!.at)![0], 0)
    grad.addColorStop(0, '#ff9a3d'); grad.addColorStop(1, '#ff3d7a')
    const full = Math.floor(t), part = t - full
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    let head: [number, number] | null = null
    for (let L = 0; L < legs.length && L <= full; L++) {
      const pts = legs[L]!
      const n = L < full ? pts.length : Math.max(1, Math.round(part * (pts.length - 1)) + 1)
      const seg = pts.slice(0, n)
      ctx.beginPath(); path({ type: 'LineString', coordinates: seg }); ctx.strokeStyle = 'rgba(255,110,90,.25)'; ctx.lineWidth = 9; ctx.stroke()
      ctx.beginPath(); path({ type: 'LineString', coordinates: seg }); ctx.strokeStyle = grad; ctx.lineWidth = 3; ctx.stroke()
      head = seg[seg.length - 1] as [number, number]
    }
    if (head && t < legs.length) {
      const h = proj(head)
      if (h) { const g = ctx.createRadialGradient(h[0], h[1], 0, h[0], h[1], 18); g.addColorStop(0, 'rgba(255,230,200,1)'); g.addColorStop(1, 'rgba(255,90,90,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h[0], h[1], 18, 0, Math.PI * 2); ctx.fill() }
    }
  }
  const centre: [number, number] = [-rot[0], -rot[1]]
  pos.value = JOURNEY.map((s) => { const q = proj(s.at); return { x: q?.[0] ?? 0, y: q?.[1] ?? 0, vis: !!q && k > 0.6 && geoDistance(s.at, centre) < Math.PI / 2 - 0.05 } })
  const stop = t < 0 ? -1 : Math.min(JOURNEY.length - 1, Math.floor(t + 0.02))
  current.value = stop
  emit('at', Math.max(0, t))
}

watch(() => props.progress, () => requestAnimationFrame(draw))
onMounted(async () => {
  try {
    const [w, n] = await Promise.all([$fetch<typeof world>('/geo/world.json'), $fetch<GeoPermissibleObjects>('/geo/nusantara.json')])
    world = w; nusantara = n; ready.value = true
  } catch { return }
  resize()
  window.addEventListener('resize', resize)
})
onBeforeUnmount(() => window.removeEventListener('resize', resize))
const dayOf = (i: number) => JOURNEY[i]!.day[locale.value === 'en' ? 'en' : 'id']
</script>

<template>
  <div ref="stage" class="absolute inset-0" role="img" :aria-label="$t('landing2.globeAria')">
    <canvas ref="canvas" class="absolute inset-0 w-full h-full" />
    <template v-for="(s, i) in JOURNEY" :key="s.key">
      <span v-if="pos[i]?.vis && i <= current" class="ng-pin" :class="{ 'is-now': i === current }" :style="{ left: pos[i]!.x - 6 + 'px', top: pos[i]!.y - 6 + 'px' }" aria-hidden="true" />
      <Transition name="ng-pop">
        <div v-if="pos[i]?.vis && i === current" class="ng-card" :style="{ left: pos[i]!.x + 'px', top: pos[i]!.y + 'px' }" aria-hidden="true">
          <img v-if="s.photo" :src="s.photo" alt="">
          <div class="ng-card-t"><span>{{ dayOf(i) }}</span><b>{{ s.name }}</b></div>
        </div>
      </Transition>
    </template>
  </div>
</template>

<style scoped>
.ng-pin {
  position: absolute; width: 12px; height: 12px; border-radius: 50%;
  background: #fff; box-shadow: 0 0 0 3px #ff6a4d, 0 0 18px 2px rgba(255, 106, 77, .7);
  animation: ng-in .4s cubic-bezier(.2, 1.6, .4, 1) both;
}
.ng-pin.is-now::after { content: ''; position: absolute; inset: -9px; border-radius: 50%; border: 2px solid rgba(255, 106, 77, .6); animation: ng-ring 1.6s ease-out infinite; }
.ng-card {
  position: absolute; width: 150px; transform: translate(-50%, calc(-100% - 18px));
  background: rgba(14, 20, 36, .62); backdrop-filter: blur(16px) saturate(1.5); -webkit-backdrop-filter: blur(16px) saturate(1.5);
  border: 1px solid rgba(255, 255, 255, .16); border-radius: 18px; padding: 6px; color: #eef2f8;
  box-shadow: 0 24px 40px -20px rgba(0, 0, 0, .8);
}
.ng-card img { width: 100%; height: 86px; object-fit: cover; border-radius: 13px; display: block; }
.ng-card-t { padding: 7px 6px 3px; display: grid; }
.ng-card-t span { font-size: 12px; color: #9fb0c8; }
.ng-card-t b { font-size: 15px; font-weight: 600; }
.ng-pop-enter-active { transition: opacity .3s, transform .5s cubic-bezier(.2, 1.4, .4, 1); }
.ng-pop-leave-active { transition: opacity .18s; }
.ng-pop-enter-from { opacity: 0; transform: translate(-50%, calc(-100% - 4px)) scale(.75); }
.ng-pop-leave-to { opacity: 0; }
@keyframes ng-in { from { transform: scale(0); } }
@keyframes ng-ring { from { transform: scale(.5); opacity: 1; } to { transform: scale(1.7); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ng-pin, .ng-pin.is-now::after { animation: none; } }
</style>
