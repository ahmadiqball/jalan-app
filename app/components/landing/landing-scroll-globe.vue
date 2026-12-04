<script setup lang="ts">
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo'
import type { GeoPermissibleObjects } from 'd3-geo'
import { JOURNEY } from '~/utils/journey'

/**
 * The globe behind the landing hero, a paper globe in the app's teal and sand. Scroll drives it (`progress` 0..1):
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
const stageW = ref(0)
// keep a photo card inside the stage (cards are 150px wide, centred on the pin)
const cardX = (x: number) => Math.min(Math.max(x, 87), stageW.value - 87)
const pos = ref(JOURNEY.map(() => ({ x: 0, y: 0, vis: false })))

let world: { land: GeoPermissibleObjects; indonesia: GeoPermissibleObjects } | null = null
let nusantara: GeoPermissibleObjects | null = null
let W = 0, H = 0, dpr = 1
// far: the planet rising from the bottom under the headline; near: Indonesia filling the screen
const FAR = { rot: [60, -8], scale: 0.5, cx: 0.5, cy: 1.18 }
const NEAR = { rot: [-120, 22], scale: 1.2, cx: 0.58, cy: 1.02 }
const NEAR_PHONE = { rot: [-113.5, 8], scale: 2.3, cx: 0.5, cy: 0.5 }
const FLY_END = 0.42 // share of the scroll spent flying in; the rest draws the route
const legs = JOURNEY.slice(1).map((s, i) => {
  const ip = geoInterpolate(JOURNEY[i]!.at, s.at)
  return Array.from({ length: 49 }, (_, k) => ip(k / 48))
})
const smooth = (x: number) => x * x * (3 - 2 * x)
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

function resize() {
  const el = stage.value, c = canvas.value
  if (!el || !c) return
  const r = el.getBoundingClientRect()
  dpr = Math.min(2, window.devicePixelRatio || 1)
  W = r.width; H = r.height; stageW.value = W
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
  // phones: the globe rises a little higher, and the close-up centres on Java to Sumba
  const phone = W < 640
  const far = phone ? { ...FAR, cy: 1.02 } : FAR, near = phone ? NEAR_PHONE : NEAR
  const rot: [number, number] = [lerp(far.rot[0]!, near.rot[0]!, k), lerp(far.rot[1]!, near.rot[1]!, k)]
  const scale = lerp(far.scale, near.scale, k), cx = W * lerp(far.cx, near.cx, k), cy = H * lerp(far.cy, near.cy, k)
  const size = Math.min(W, H) * (W < 640 ? 1.25 : 1)

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)

  const proj = geoOrthographic().clipAngle(90).scale(size * scale).translate([cx, cy]).rotate(rot)
  const path = geoPath(proj, ctx)
  const R = proj.scale()
  // soft halo, then the sea
  const glow = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.22)
  glow.addColorStop(0, 'rgba(255,255,255,.7)'); glow.addColorStop(0.4, 'rgba(255,240,220,.3)'); glow.addColorStop(1, 'rgba(255,240,220,0)')
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.22, 0, Math.PI * 2); ctx.fill()
  const sea = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.5, R * 0.05, cx, cy, R)
  sea.addColorStop(0, '#8FD6D0'); sea.addColorStop(1, '#2E9A9A')
  ctx.beginPath(); path({ type: 'Sphere' }); ctx.fillStyle = sea; ctx.fill()
  ctx.beginPath(); path(geoGraticule10()); ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 1; ctx.stroke()
  const closeUp = k > 0.6 && nusantara
  ctx.beginPath(); path(closeUp ? nusantara! : world.land); ctx.fillStyle = '#FFFDF7'; ctx.fill(); ctx.strokeStyle = 'rgba(10,79,85,.35)'; ctx.lineWidth = 0.8; ctx.stroke()
  ctx.beginPath(); path(world.indonesia); ctx.fillStyle = `rgba(246,196,83,${0.9 - 0.25 * k})`; ctx.fill()

  // the route in terracotta, with a glowing head
  if (t >= 0) {
    const grad = ctx.createLinearGradient(proj(JOURNEY[0]!.at)![0], 0, proj(JOURNEY[JOURNEY.length - 1]!.at)![0], 0)
    grad.addColorStop(0, '#D98F3B'); grad.addColorStop(1, '#B8521F')
    const full = Math.floor(t), part = t - full
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    let head: [number, number] | null = null
    for (let L = 0; L < legs.length && L <= full; L++) {
      const pts = legs[L]!
      const n = L < full ? pts.length : Math.max(1, Math.round(part * (pts.length - 1)) + 1)
      const seg = pts.slice(0, n)
      ctx.beginPath(); path({ type: 'LineString', coordinates: seg }); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 8; ctx.stroke()
      ctx.beginPath(); path({ type: 'LineString', coordinates: seg }); ctx.strokeStyle = grad; ctx.lineWidth = 3.5; ctx.stroke()
      head = seg[seg.length - 1] as [number, number]
    }
    if (head && t < legs.length) {
      const h = proj(head)
      if (h) { const g = ctx.createRadialGradient(h[0], h[1], 0, h[0], h[1], 18); g.addColorStop(0, 'rgba(240,113,58,.9)'); g.addColorStop(1, 'rgba(240,113,58,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h[0], h[1], 18, 0, Math.PI * 2); ctx.fill() }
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
  <div ref="stage" class="absolute inset-0" role="img" :aria-label="$t('landing.globeAria')">
    <canvas ref="canvas" class="absolute inset-0 w-full h-full" />
    <template v-for="(s, i) in JOURNEY" :key="s.key">
      <span v-if="pos[i]?.vis && i <= current" class="ng-pin" :class="{ 'is-now': i === current }" :style="{ left: pos[i]!.x - 6 + 'px', top: pos[i]!.y - 6 + 'px' }" aria-hidden="true" />
      <Transition name="ng-pop">
        <div v-if="pos[i]?.vis && i === current" class="ng-card" :style="{ left: cardX(pos[i]!.x) + 'px', top: pos[i]!.y + 'px' }" aria-hidden="true">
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
  background: #fff; box-shadow: 0 0 0 3px #B8521F, 0 6px 14px -2px rgba(16, 38, 43, .35);
  animation: ng-in .4s cubic-bezier(.2, 1.6, .4, 1) both;
}
.ng-pin.is-now::after { content: ''; position: absolute; inset: -9px; border-radius: 50%; border: 2px solid rgba(184, 82, 31, .55); animation: ng-ring 1.6s ease-out infinite; }
.ng-card {
  position: absolute; width: 150px; transform: translate(-50%, calc(-100% - 18px));
  background: #fff; border: 1px solid #EDE9DA; border-radius: 18px; padding: 6px; color: #10262B;
  box-shadow: 0 24px 40px -20px rgba(16, 38, 43, .45); rotate: -2deg;
}
.ng-card img { width: 100%; height: 86px; object-fit: cover; border-radius: 13px; display: block; }
.ng-card-t { padding: 7px 6px 3px; display: grid; }
.ng-card-t span { font-size: 12px; color: #566669; }
.ng-card-t b { font-size: 15px; font-weight: 600; font-family: 'Bricolage Grotesque', system-ui, sans-serif; }
.ng-pop-enter-active { transition: opacity .3s, transform .5s cubic-bezier(.2, 1.4, .4, 1); }
.ng-pop-leave-active { transition: opacity .18s; }
.ng-pop-enter-from { opacity: 0; transform: translate(-50%, calc(-100% - 4px)) scale(.75); }
.ng-pop-leave-to { opacity: 0; }
@keyframes ng-in { from { transform: scale(0); } }
@keyframes ng-ring { from { transform: scale(.5); opacity: 1; } to { transform: scale(1.7); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ng-pin, .ng-pin.is-now::after { animation: none; } }
</style>
