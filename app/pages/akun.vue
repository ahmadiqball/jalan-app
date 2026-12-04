<script setup lang="ts">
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
</script>

<template>
  <div class="flex-1 w-full max-w-[640px] mx-auto p-[30px_16px_60px] md:p-[30px_32px_60px] flex flex-col gap-5 anim-rise">
    <h1 class="app-sky font-display text-[32px] sm:text-[40px] font-700 tracking-[-.02em] leading-[1.1]">{{ $t('account.title') }}</h1>

    <section class="card p-5 flex items-center gap-4" :aria-label="$t('account.profile')">
      <span class="w-12 h-12 rounded-full bg-sand-100 flex items-center justify-center text-[16px] font-700 text-ink-2 shrink-0" aria-hidden="true">{{ session.initials }}</span>
      <div class="min-w-0">
        <div class="text-[16px] font-700 truncate">{{ session.name }}</div>
        <div class="text-[14px] text-ink-2 truncate">{{ methods?.email || session.email }}</div>
      </div>
    </section>

    <section class="card p-5 flex flex-col gap-4" aria-labelledby="methods-h">
      <div>
        <h2 id="methods-h" class="font-display text-[20px] font-600">{{ $t('account.methodsTitle') }}</h2>
        <p class="text-[14px] text-ink-2 mt-1">{{ methods && !methods.google ? $t('account.methodsSubTeam') : $t('account.methodsSub') }}</p>
      </div>
      <ul class="flex flex-col" :aria-busy="!methods">
        <li class="flex items-center gap-3 py-3 border-t border-sand-line">
          <i class="i-lucide-chrome text-[20px] text-ink-2 shrink-0" aria-hidden="true" />
          <span class="flex-1 text-[14px] font-600">Google</span>
          <span v-if="methods" class="text-[14px]" :class="methods.google ? 'text-teal-700 font-600' : 'text-muted'">{{ methods.google ? $t('account.on') : $t('account.off') }}</span>
        </li>
        <li class="flex items-center gap-3 py-3 border-t border-sand-line">
          <i class="i-lucide-key-round text-[20px] text-ink-2 shrink-0" aria-hidden="true" />
          <span class="flex-1 min-w-0">
            <span class="block text-[14px] font-600">{{ $t('account.emailPassword') }}</span>
            <span class="block text-[12px] text-muted truncate">{{ methods?.email }}</span>
          </span>
          <span v-if="methods" class="text-[14px]" :class="methods.password ? 'text-teal-700 font-600' : 'text-muted'">{{ methods.password ? $t('account.on') : $t('account.off') }}</span>
        </li>
      </ul>
    </section>

    <section class="card p-5 flex flex-col gap-3" aria-labelledby="pw-h">
      <div>
        <h2 id="pw-h" class="font-display text-[20px] font-600">{{ methods?.password ? $t('account.changeTitle') : $t('account.setTitle') }}</h2>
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
        <label class="flex items-center gap-2 text-[14px] text-ink-2 cursor-pointer self-start">
          <input v-model="show" type="checkbox" class="w-4 h-4 accent-teal-600"> {{ $t('account.showPw') }}
        </label>
        <div v-if="err" class="bg-warn-bg text-warn-fg rounded-banner px-[14px] py-[10px] text-[14px] font-600" role="alert">
          {{ err }}
          <button v-if="err === $t('account.pwReauth')" type="button" class="block mt-2 underline font-700" @click="reauth">{{ $t('account.reauthCta') }}</button>
        </div>
        <CoreButton type="submit" variant="primary" class="self-start" :disabled="busy">{{ busy ? $t('login.busy') : methods?.password ? $t('account.changeCta') : $t('account.setCta') }}</CoreButton>
      </form>
      <p class="text-[12px] text-muted leading-[1.5] border-t border-sand-line pt-3">{{ $t('account.forgotNote') }}</p>
    </section>
  </div>
</template>
