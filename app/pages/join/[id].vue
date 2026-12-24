<script setup lang="ts">
definePageMeta({ layout: 'blank', public: true })
const { t } = useI18n()
useHead({ title: () => t('joinPage.title') + ' · Kelana' })

const route = useRoute()
const session = useSessionStore()
const { apiFetch } = useApi()
const shareId = computed(() => String(route.params.id || ''))

const state = ref<'working' | 'error' | 'not-invited'>('working')
const { signOut } = useAuth()
async function otherAccount() {
  await signOut()
  await navigateTo(`/masuk?next=${encodeURIComponent('/join/' + shareId.value)}`)
}
const message = ref('')

onMounted(async () => {
  // joining needs an account — send them to sign in first
  if (!session.authed) {
    return navigateTo(`/masuk?next=${encodeURIComponent('/join/' + shareId.value)}`)
  }
  try {
    const { id } = await apiFetch<{ id: string }>(`/api/share/${shareId.value}/join`, { method: 'POST' })
    await navigateTo(`/trip/${id}`)
  } catch (e) {
    const err = e as { statusCode?: number; data?: { message?: string; data?: { reason?: string } } }
    if (err.statusCode === 403) { state.value = 'not-invited'; return }
    state.value = 'error'
    message.value = (err.statusCode === 402 && err.data?.message) || t('joinPage.fail')
  }
})
</script>

<template>
  <div class="min-h-[100svh] grid place-items-center p-6 paper-map">
    <div class="join-card lx-tape max-w-[360px] w-full text-center flex flex-col items-center gap-3">
      <CoreLogo :size="30" />
      <template v-if="state === 'working'">
        <i class="i-lucide-loader-circle animate-spin motion-reduce:animate-none text-[24px] text-teal-600 mt-2" aria-hidden="true" />
        <p class="text-[15px] text-ink-2" role="status">{{ message || $t('joinPage.working') }}</p>
      </template>
      <template v-else-if="state === 'not-invited'">
        <i class="i-lucide-user-x text-[26px] text-warn-fg mt-2" aria-hidden="true" />
        <h1 class="font-display text-[22px] font-700">{{ $t('joinPage.notInvitedTitle') }}</h1>
        <p class="text-[14.5px] text-ink-2 leading-[1.5]" role="alert">{{ $t('joinPage.notInvited', { email: session.email }) }}</p>
        <div class="flex flex-col gap-2 w-full mt-2">
          <CoreButton variant="ghost" block @click="otherAccount">{{ $t('joinPage.otherAccount') }}</CoreButton>
          <NuxtLink to="/beranda"><CoreButton variant="ghost" block>{{ $t('joinPage.home') }}</CoreButton></NuxtLink>
        </div>
      </template>
      <template v-else>
        <i class="i-lucide-link-2-off text-[26px] text-warn-fg mt-2" aria-hidden="true" />
        <h1 class="font-display text-[22px] font-700">{{ $t('joinPage.failTitle') }}</h1>
        <p class="text-[14.5px] text-ink-2 leading-[1.5]" role="alert">{{ message }}</p>
        <NuxtLink to="/beranda" class="mt-2"><CoreButton variant="ghost">{{ $t('joinPage.home') }}</CoreButton></NuxtLink>
      </template>
    </div>
  </div>
</template>

<style scoped>
.join-card { position: relative; padding: 34px 28px 28px; background: #fff; border-radius: 6px; rotate: -1deg; box-shadow: 0 28px 44px -28px rgba(16, 38, 43, .7); }
</style>
