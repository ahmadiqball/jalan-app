<script setup lang="ts">
/**
 * The sky above the hero globe: drifting clouds, a plane leaving a dashed
 * trail, two hot-air balloons and a couple of pinned holiday photos in the
 * empty sides. Everything lifts away and fades as the globe takes over
 * (`out` 0..1). Decorative only. With reduced motion it all stands still.
 */
defineProps<{ out: number }>()
const still = ref(true)
onMounted(() => { still.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches })
const FLIGHT = 'M -120 520 C 120 300, 380 96, 720 104 S 1260 170, 1580 40'
</script>

<template>
  <div class="sky" aria-hidden="true" :style="{ opacity: Math.max(0, 1 - out * 1.3), transform: `translateY(${-out * 140}px)` }">
    <span class="cloud c1" /><span class="cloud c2" /><span class="cloud c3" /><span class="cloud c4" />

    <!-- the plane and its trail -->
    <svg class="flight" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <mask id="trail-mask">
          <path :d="FLIGHT" fill="none" stroke="#fff" stroke-width="10" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100">
            <animate v-if="!still" attributeName="stroke-dashoffset" values="100;0;0" keyTimes="0;.82;1" dur="16s" repeatCount="indefinite" />
          </path>
        </mask>
      </defs>
      <path :d="FLIGHT" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round" :mask="still ? undefined : 'url(#trail-mask)'" opacity=".95" />
      <g v-if="!still">
        <animateMotion :path="FLIGHT" dur="16s" keyPoints="0;1;1" keyTimes="0;.82;1" calcMode="linear" rotate="auto" repeatCount="indefinite" />
        <g transform="scale(1.15)">
          <!-- top-down airliner pointing along +x -->
          <path d="M22 0 C22 -2.4 19 -3 16 -3 L4 -3 L-6 -17 L-11 -17 L-5 -3 L-15 -3 L-20 -9 L-24 -9 L-21 0 L-24 9 L-20 9 L-15 3 L-5 3 L-11 17 L-6 17 L4 3 L16 3 C19 3 22 2.4 22 0 Z" fill="#fff" stroke="#10262B" stroke-width="1.2" stroke-linejoin="round" />
          <path d="M-20 -9 L-24 -9 L-21 0 L-24 9 L-20 9 L-17 0 Z" fill="#B8521F" />
        </g>
      </g>
    </svg>

    <!-- balloons -->
    <svg class="balloon b1" viewBox="0 0 80 120">
      <path d="M40 4 C18 4 4 20 4 40 C4 62 26 76 34 88 L46 88 C54 76 76 62 76 40 C76 20 62 4 40 4 Z" fill="#F6C453" />
      <path d="M40 4 C30 4 24 22 24 40 C24 60 32 74 36 88 L44 88 C48 74 56 60 56 40 C56 22 50 4 40 4 Z" fill="#B8521F" />
      <path d="M40 4 C37 4 35 22 35 40 C35 60 38 74 39 88 L41 88 C42 74 45 60 45 40 C45 22 43 4 40 4 Z" fill="#FFF6E5" />
      <path d="M34 88 L36 100 M46 88 L44 100" stroke="#10262B" stroke-width="1.4" />
      <rect x="34" y="100" width="12" height="10" rx="2" fill="#8A5A2B" />
    </svg>
    <svg class="balloon b2" viewBox="0 0 80 120">
      <path d="M40 4 C18 4 4 20 4 40 C4 62 26 76 34 88 L46 88 C54 76 76 62 76 40 C76 20 62 4 40 4 Z" fill="#0E6E76" />
      <path d="M40 4 C30 4 24 22 24 40 C24 60 32 74 36 88 L44 88 C48 74 56 60 56 40 C56 22 50 4 40 4 Z" fill="#9ED3E6" />
      <path d="M40 4 C37 4 35 22 35 40 C35 60 38 74 39 88 L41 88 C42 74 45 60 45 40 C45 22 43 4 40 4 Z" fill="#F4A6A0" />
      <path d="M34 88 L36 100 M46 88 L44 100" stroke="#10262B" stroke-width="1.4" />
      <rect x="34" y="100" width="12" height="10" rx="2" fill="#8A5A2B" />
    </svg>

    <!-- pinned holiday photos in the empty sides -->
    <figure class="snapshot lx-tape s1" style="--r:-7deg; --tape:#9ED3E6">
      <img src="/img/photo-bromo.jpg" alt="">
      <figcaption>Bromo, 05.15</figcaption>
    </figure>
    <figure class="snapshot lx-pin s2" style="--r:6deg; --pin:#F0713A">
      <img src="/img/photo-sumba.jpg" alt="">
      <figcaption>Walakiri, senja</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.sky { position: absolute; inset: 0; pointer-events: none; will-change: transform, opacity; }
.flight { position: absolute; inset: 0; width: 100%; height: 100%; }

.cloud { position: absolute; border-radius: 999px; background: #fff; opacity: .85; filter: blur(1px); animation: drift 70s linear infinite; }
.cloud::before, .cloud::after { content: ''; position: absolute; border-radius: 50%; background: inherit; }
.cloud::before { width: 55%; height: 170%; left: 14%; bottom: 20%; }
.cloud::after { width: 40%; height: 130%; right: 14%; bottom: 25%; }
.c1 { width: 170px; height: 40px; top: 19%; left: 4%; }
.c2 { width: 120px; height: 30px; top: 12%; right: 10%; animation-duration: 90s; animation-delay: -30s; opacity: .7; }
.c3 { width: 210px; height: 46px; top: 54%; right: -2%; animation-duration: 110s; animation-delay: -60s; }
.c4 { width: 110px; height: 26px; top: 64%; left: 2%; animation-duration: 80s; animation-delay: -15s; opacity: .65; }
@keyframes drift { from { translate: -40px 0; } 50% { translate: 40px 0; } to { translate: -40px 0; } }

.balloon { position: absolute; animation: bob 7s ease-in-out infinite; transform-origin: 50% 0; }
.b1 { width: 84px; top: 24%; left: 12%; }
.b2 { width: 52px; top: 13%; right: 9%; animation-duration: 9s; animation-delay: -3s; }
@keyframes bob { 0%, 100% { transform: translateY(0) rotate(-2deg); } 50% { transform: translateY(-16px) rotate(2deg); } }

.snapshot { position: absolute; width: 150px; margin: 0; padding: 8px 8px 10px; background: #fff; border-radius: 4px; rotate: var(--r); box-shadow: 0 22px 34px -20px rgba(16, 38, 43, .55); }
.snapshot img { width: 100%; height: 112px; object-fit: cover; display: block; }
.snapshot figcaption { padding-top: 7px; font-size: 12px; font-weight: 700; color: #33474C; text-align: center; }
.s1 { left: 4%; top: 52%; }
.s2 { right: 4%; top: 32%; }

/* the sides only exist on wide screens; phones keep the plane, clouds and one balloon */
@media (max-width: 1099px) { .snapshot { display: none; } .b1 { width: 56px; top: 64%; left: 5%; } .b2 { width: 38px; top: 12%; right: 6%; } }
@media (max-width: 640px) { .b1 { top: 70%; left: 4%; width: 46px; } .c3 { display: none; } }
@media (prefers-reduced-motion: reduce) { .cloud, .balloon { animation: none; } }
</style>
