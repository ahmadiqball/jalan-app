<script setup lang="ts">
import { PLANS } from '#shared/utils/plans'
/**
 * Akun: who you are and how you can sign in. Accounts are made with Google;
 * here you can add a password so the same account also opens with your
 * email and that password. Forgetting it is fine: sign in with Google and
 * set a new one, so no reset emails are needed.
 */
const { t } = useI18n()
useHead({ title: () => t('account.title') + ' · Kelana' })
const session = useSessionStore()
const { signInMethods, setPassword, signInGoogle } = useAuth()
const { flash } = useToast()

const methods = ref<{ google: boolean; password: boolean; email: string } | null>(null)
onMounted(async () => { methods.value = await signInMethods() })

const pw = ref('')
const pw2 = ref('')
const show = ref(false)
const busy = ref(false)
const err = ref('')
const MIN = 8
const tooShort = computed(() => pw.value.length > 0 && pw.value.length < MIN)
const mismatch = computed(() => pw2.value.length > 0 && pw.value !== pw2.value)

async function save() {
  err.value = ''
  if (pw.value.length < MIN) { err.value = t('account.pwShort', { n: MIN }); return }
  if (pw.value !== pw2.value) { err.value = t('account.pwMismatch'); return }
  busy.value = true
  const r = await setPassword(pw.value)
  busy.value = false
  if (r.ok) {
    flash(methods.value?.password ? t('account.pwChanged') : t('account.pwSet'))
    pw.value = ''
    pw2.value = ''
    if (methods.value) methods.value.password = true
    return
  }
  err.value = r.error === 'reauth' ? t('account.pwReauth') : r.error === 'same' ? t('account.pwSame') : r.error === 'weak' ? t('account.pwWeak') : t('account.pwError')
}
// Supabase asks for a recent sign-in before a password change: sign in with Google again, back to here
const reauth = () => signInGoogle('/akun')

const localePath = useLocalePath()
const { sub } = useSubscription()
const planName = computed(() => (sub.value.plan ? PLANS[sub.value.plan].name : ''))
</script>

<template>
  <div class="flex-1 w-full max-w-[960px] mx-auto p-[30px_20px_64px] md:p-[30px_32px_72px] flex flex-col gap-7 anim-rise">
    <h1 class="app-sky font-display text-[32px] sm:text-[40px] font-700 tracking-[-.02em] leading-[1.1]">{{ $t('account.title') }}</h1>

    <div class="grid gap-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] items-start">
      <!-- the passport: who you are, how you get in, what you travel on -->
      <section class="passport" :aria-label="$t('account.profile')">
        <div class="pp-head">
          <span class="text-[11px] font-800 uppercase tracking-[.18em]">Kelana · {{ $t('account.passport') }}</span>
          <i class="i-lucide-globe-2 text-[18px]" aria-hidden="true" />
        </div>
        <div class="pp-id">
          <span class="pp-photo" aria-hidden="true">{{ session.initials }}</span>
          <div class="min-w-0">
            <div class="pp-label">{{ $t('account.name') }}</div>
            <div class="text-[19px] font-700 truncate">{{ session.name }}</div>
            <div class="pp-label mt-2">Email</div>
            <div class="text-[14px] text-ink-2 truncate">{{ methods?.email || session.email }}</div>
          </div>
        </div>
        <div class="pp-label px-5 mt-1">{{ $t('account.methodsTitle') }}</div>
        <ul class="pp-stamps" :aria-busy="!methods">
          <li class="pp-stamp" :class="{ on: methods?.google }" style="--r:-6deg">
            <i class="i-lucide-chrome text-[20px]" aria-hidden="true" />
            <span class="font-800">Google</span>
            <span class="text-[12px] font-700">{{ methods ? (methods.google ? $t('account.on') : $t('account.off')) : '…' }}</span>
          </li>
          <li class="pp-stamp" :class="{ on: methods?.password }" style="--r:5deg">
            <i class="i-lucide-key-round text-[20px]" aria-hidden="true" />
            <span class="font-800">{{ $t('account.emailPassword') }}</span>
            <span class="text-[12px] font-700">{{ methods ? (methods.password ? $t('account.on') : $t('account.off')) : '…' }}</span>
          </li>
        </ul>
        <p class="text-[13px] text-ink-2 px-5 leading-[1.5]">{{ methods && !methods.google ? $t('account.methodsSubTeam') : $t('account.methodsSub') }}</p>
        <ClientOnly>
          <NuxtLink :to="localePath(sub.status === 'active' ? '/langganan/saya' : '/langganan')" class="pp-plan">
            <i class="i-lucide-ticket text-[20px]" aria-hidden="true" />
            <span class="min-w-0 flex-1">
              <span class="pp-label block">{{ $t('account.plan') }}</span>
              <span class="block text-[15px] font-700 truncate">{{ planName || (sub.status === 'unlimited' ? $t('account.planTeam') : $t('account.planNone')) }}</span>
            </span>
            <i class="i-lucide-chevron-right text-[18px] opacity-60" aria-hidden="true" />
          </NuxtLink>
        </ClientOnly>
      </section>

      <section class="card p-5 md:p-6 flex flex-col gap-3" aria-labelledby="pw-h">
        <div>
          <h2 id="pw-h" class="font-display text-[22px] font-700">{{ methods?.password ? $t('account.changeTitle') : $t('account.setTitle') }}</h2>
          <p class="text-[14px] text-ink-2 mt-1">{{ methods?.password ? $t('account.changeSub') : $t('account.setSub', { email: methods?.email || session.email }) }}</p>
        </div>
        <form class="flex flex-col gap-3" novalidate @submit.prevent="save">
          <!-- lets password managers save the pair under the right account -->
          <input type="email" :value="methods?.email || session.email" autocomplete="username" class="sr-only" tabindex="-1" aria-hidden="true" readonly>
          <label class="flex flex-col gap-2">
            <span class="text-[14px] font-600 text-ink-2">{{ $t('account.newPw') }}</span>
            <input v-model="pw" :type="show ? 'text' : 'password'" autocomplete="new-password" class="field" :aria-invalid="tooShort || undefined" minlength="8">
            <span v-if="tooShort" class="text-[12px] text-warn-fg">{{ $t('account.pwShort', { n: MIN }) }}</span>
          </label>
          <label class="flex flex-col gap-2">
            <span class="text-[14px] font-600 text-ink-2">{{ $t('account.repeatPw') }}</span>
            <input v-model="pw2" :type="show ? 'text' : 'password'" autocomplete="new-password" class="field" :aria-invalid="mismatch || undefined">
            <span v-if="mismatch" class="text-[12px] text-warn-fg">{{ $t('account.pwMismatch') }}</span>
          </label>
          <label class="flex items-center gap-2 text-[14px] text-ink-2 cursor-pointer self-start min-h-[32px]">
            <input v-model="show" type="checkbox" class="w-4 h-4 accent-teal-600"> {{ $t('account.showPw') }}
          </label>
          <div v-if="err" class="bg-warn-bg text-warn-fg rounded-banner px-[14px] py-[10px] text-[14px] font-600" role="alert">
            {{ err }}
            <button v-if="err === $t('account.pwReauth')" type="button" class="block mt-2 underline font-700" @click="reauth">{{ $t('account.reauthCta') }}</button>
          </div>
          <CoreButton type="submit" variant="primary" class="self-start" :disabled="busy">{{ busy ? $t('login.busy') : methods?.password ? $t('account.changeCta') : $t('account.setCta') }}</CoreButton>
        </form>
        <p class="text-[12.5px] text-muted leading-[1.5] border-t border-dashed border-sand-line pt-3">{{ $t('account.forgotNote') }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.passport { position: relative; display: flex; flex-direction: column; gap: 12px; padding-bottom: 18px; background: #F4F0E4; border-radius: 10px 22px 22px 10px; box-shadow: inset 10px 0 0 #0E6E76, 0 26px 44px -30px rgba(16, 38, 43, .8); overflow: hidden; rotate: -.6deg; }
.pp-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 20px 12px 26px; background: #0E6E76; color: #F6C453; }
.pp-id { display: flex; gap: 16px; align-items: center; padding: 6px 20px 4px 26px; }
.pp-photo { flex: none; width: 76px; height: 92px; display: grid; place-items: center; background: #fff; border-radius: 6px; font-family: 'Bricolage Grotesque', 'Plus Jakarta Sans', system-ui, sans-serif; font-size: 28px; font-weight: 800; color: #0E6E76; box-shadow: inset 0 0 0 1px rgba(16, 38, 43, .1); }
.pp-label { font-size: 10.5px; font-weight: 800; letter-spacing: .14em; text-transform: uppercase; color: #5E6E71; }
.passport > .pp-label { padding-left: 26px; }
.pp-stamps { display: flex; gap: 14px; padding: 2px 20px 2px 26px; flex-wrap: wrap; }
.pp-stamp { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 2px; min-width: 112px; max-width: 160px; padding: 10px 12px; border-radius: 12px; border: 2.5px dashed rgba(16, 38, 43, .22); color: #8A9799; rotate: var(--r); font-size: 13px; }
.pp-stamp.on { border-style: solid; border-color: #0E6E76; color: #0E6E76; background: rgba(14, 110, 118, .06); }
.passport > p { padding-left: 26px; }
.pp-plan { display: flex; align-items: center; gap: 12px; margin: 4px 18px 0 26px; padding: 12px 14px; border-radius: 14px; background: #fff; color: #10262B; box-shadow: 0 10px 18px -14px rgba(16, 38, 43, .6); transition: translate .2s; }
.pp-plan:hover { translate: 0 -2px; color: #10262B; }
@media (max-width: 767px) { .passport { rotate: 0deg; } }
</style>
