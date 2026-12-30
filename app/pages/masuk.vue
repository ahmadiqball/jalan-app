<script setup lang="ts">
definePageMeta({ layout: 'blank', public: true })
const { t } = useI18n()
useHead({ title: () => t('login.title') + ' · Kelana' })

const session = useSessionStore()
const route = useRoute()
const localePath = useLocalePath()
const { signInGoogle, signInPassword } = useAuth()

const err = ref('')
const busy = ref(false)

// where to land after sign-in (locale prefix stripped so we can re-localize it)
const next = computed(() => {
  const n = String(route.query.next || '').replace(/^\/en(?=\/|$)/, '')
  // same-site paths only ("//host" would leave the site)
  return n.startsWith('/') && !n.startsWith('//') ? n : '/beranda'
})

// forward onward the moment we're authed — covers the OAuth redirect, whose
// session hydrates asynchronously after this page has already mounted.
watch(
  () => session.authed,
  (v) => { if (v && import.meta.client) navigateTo(localePath(next.value)) },
  { immediate: true },
)

async function google() {
  if (busy.value) return
  busy.value = true
  const r = await signInGoogle(next.value)
  busy.value = false
  if (!r.ok) err.value = r.error || t('login.googleError')
}

// email + password: the second way into an account made with Google
const forgotOpen = ref(false)
const email = ref('')
const password = ref('')
async function emailSignIn() {
  if (busy.value) return
  err.value = ''
  if (!email.value.trim() || !password.value) { err.value = t('login.emailMissing'); return }
  busy.value = true
  const r = await signInPassword(email.value, password.value)
  busy.value = false
  if (!r.ok) err.value = r.error === 'invalid' ? t('login.emailInvalid') : r.error === 'unconfirmed' ? t('login.emailUnconfirmed') : t('login.emailError')
}
</script>

<template>
  <div class="min-h-[100svh] flex flex-wrap paper-map">
    <!-- left panel -->
    <div class="login-sky flex-1 basis-[480px] relative overflow-hidden flex flex-col gap-6 p-[32px_24px_0] md:p-[44px_48px_0]">
      <NuxtLink :to="localePath('/')" class="self-start rounded-md focus-visible:outline-2 focus-visible:outline-teal-700" :aria-label="$t('visitorNav.home')">
        <CoreLogo :size="34" :text-size="23" />
      </NuxtLink>
      <div class="max-w-[440px] flex flex-col gap-4 mt-4 md:mt-8">
        <div class="font-display text-[clamp(32px,3.8vw,46px)] leading-[1.08] font-700 tracking-[-.02em] text-ink [text-wrap:pretty]">
          {{ $t('login.headline') }}
        </div>
        <div class="text-[16px] leading-[1.55] text-ink-2 max-w-[380px]">
          {{ $t('login.blurb') }}
        </div>
      </div>
      <!-- the watercolor sits on the paper (multiply) and runs off the panel's edge -->
      <img src="/img/guides-hero.webp" alt="" width="1536" height="1024" class="login-art block w-[135%] max-w-none h-auto mt-auto ml-[-30%] self-start mix-blend-multiply pointer-events-none select-none">
    </div>

    <!-- right: sign-in -->
    <div class="login-side flex-1 basis-[420px] flex items-center justify-center p-[48px_32px]">
      <!-- the form is a postcard taped to the page -->
      <div class="login-card lx-tape w-full max-w-[420px] flex flex-col gap-[22px] anim-rise">
        <span class="stamp login-stamp" aria-hidden="true"><i class="i-lucide-plane text-[13px]" />Kelana</span>
        <div>
          <div class="font-display text-[32px] font-600">{{ $t('login.title') }}</div>
          <div class="text-[14px] text-ink-2 mt-[6px]">{{ $t('login.subtitle') }}</div>
        </div>

        <div v-if="err" class="bg-warn-bg text-warn-fg rounded-banner px-[14px] py-[10px] text-[14px] font-600">{{ err }}</div>

        <div class="flex flex-col gap-[11px]">
          <CoreButton variant="primary" block :disabled="busy" @click="google">
            <i class="i-lucide-chrome text-[16px]" /> {{ busy ? $t('login.busy') : $t('login.google') }}
          </CoreButton>
        </div>

        <!-- a second way in: the password set on /akun (or a team-made account) -->
        <div class="flex items-center gap-3 text-[12px] text-muted" aria-hidden="true">
          <span class="flex-1 h-px bg-sand-line" />{{ $t('login.or') }}<span class="flex-1 h-px bg-sand-line" />
        </div>
        <form class="flex flex-col gap-3" novalidate :aria-label="$t('login.emailForm')" @submit.prevent="emailSignIn">
          <label class="flex flex-col gap-2">
            <span class="text-[14px] font-600 text-ink-2">{{ $t('login.emailLabel') }}</span>
            <input v-model="email" type="email" name="email" autocomplete="username" inputmode="email" class="field" required>
          </label>
          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between gap-2">
              <label for="login-password" class="text-[14px] font-600 text-ink-2">{{ $t('login.passwordLabel') }}</label>
              <button type="button" class="min-h-8 text-[12px] font-600 text-teal-700 hover:underline" :aria-expanded="forgotOpen" @click="forgotOpen = !forgotOpen">{{ $t('login.forgot') }}</button>
            </div>
            <input id="login-password" v-model="password" type="password" name="password" autocomplete="current-password" class="field" required>
          </div>
          <p v-if="forgotOpen" class="text-[14px] text-ink-2 bg-sand-100 rounded-banner px-[14px] py-[10px] leading-[1.5]">{{ $t('login.forgotBody') }}</p>
          <CoreButton type="submit" variant="ghost" block :disabled="busy">{{ busy ? $t('login.busy') : $t('login.emailSubmit') }}</CoreButton>
        </form>


        <div class="border-t border-sand-line pt-4 text-[14px] text-muted">
          {{ $t('login.noAccount') }}
          <button type="button" class="font-700 text-teal-700 hover:underline" @click="google">{{ $t('login.signUpGoogle') }}</button>
        </div>
        <i18n-t keypath="legal.agreeSignin" tag="p" class="text-[12.5px] text-muted leading-[1.5] -mt-2" scope="global">
          <template #terms><NuxtLink :to="localePath('/syarat')" class="underline font-600 text-ink-2">{{ $t('legal.terms') }}</NuxtLink></template>
          <template #privacy><NuxtLink :to="localePath('/privasi')" class="underline font-600 text-ink-2">{{ $t('legal.privacy') }}</NuxtLink></template>
        </i18n-t>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-sky { background: linear-gradient(180deg, #9ED3E6 0%, #C4E4EE 30%, #EAF3EE 52%, rgba(251, 250, 245, 0) 72%); }
.login-card { position: relative; background: #fff; border-radius: 18px; padding: 34px 28px 26px; --tape: #F6C453; box-shadow: 0 30px 50px -32px rgba(16, 38, 43, .55), 0 0 0 1px rgba(16, 38, 43, .05); }
.login-stamp { position: absolute; top: 18px; right: 18px; color: #B8521F; }
@media (max-width: 640px) { .login-card { padding: 30px 20px 22px; } }
/* phones: the painting shrinks to a strip so the sign-in card is on the first screen */
@media (max-width: 767px) {
  .login-sky { gap: 14px; padding-top: 22px; }
  .login-art { width: calc(100% + 48px); margin: 0 -24px; height: 132px; object-fit: cover; object-position: 50% 42%; }
  .login-side { padding: 0 16px 40px; margin-top: -26px; position: relative; }
}
</style>
