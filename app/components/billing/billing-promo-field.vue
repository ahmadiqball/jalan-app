<script setup lang="ts">
/**
 * "Punya kode promo?" on the plans page: opens a field, checks the code for every
 * plan, and says why it can't be used. Signed-out visitors are asked to sign in;
 * their code stays on the device.
 */
/** on the order page: why the code doesn't fit this order */
const props = defineProps<{ miss?: string }>()
const session = useSessionStore()
const localePath = useLocalePath()
const { code, checking, error, blocked, apply, clear } = usePromo()

const open = ref(false)
const draft = ref('')
watch(code, (c) => { if (c) { open.value = true; draft.value = c } }, { immediate: true })
// a code from a shared link shows even before sign-in
onMounted(() => {
  const stored = readStoredCode()
  if (stored && !draft.value) { open.value = true; draft.value = stored }
})

async function submit() {
  await apply(draft.value)
}
function remove() {
  clear()
  draft.value = ''
}
const signInTo = computed(() => localePath(`/masuk?next=${encodeURIComponent('/langganan')}`))
</script>

<template>
  <div class="promo">
    <button v-if="!open" type="button" class="promo-toggle" @click="open = true">
      <i class="i-lucide-ticket-percent text-[16px]" aria-hidden="true" />{{ $t('billing.promo.toggle') }}
    </button>
    <template v-else>
      <div v-if="!session.authed" class="flex flex-wrap items-center gap-3 text-[14px] text-ink-2">
        <span>{{ draft ? $t('billing.promo.applied', { code: draft }) + ' · ' : '' }}</span>
        <NuxtLink :to="signInTo" class="font-700 text-teal-700 underline">{{ $t('billing.promo.signIn') }}</NuxtLink>
      </div>
      <div v-else-if="code && !error" class="promo-chip" role="status">
        <i class="i-lucide-ticket-percent text-[16px] text-teal-700" aria-hidden="true" />
        <span class="font-700 money">{{ code }}</span>
        <span v-if="props.miss || blocked" class="text-warn-fg">· {{ props.miss || blocked }}</span>
        <span v-else class="text-ink-2">· {{ $t('billing.promo.inUse') }}</span>
        <button type="button" class="promo-x" :aria-label="$t('billing.promo.remove')" @click="remove"><i class="i-lucide-x text-[16px]" aria-hidden="true" /></button>
      </div>
      <form v-else class="flex flex-wrap items-start gap-2" @submit.prevent="submit">
        <label class="sr-only" for="promo-code">{{ $t('billing.promo.label') }}</label>
        <div class="flex flex-col gap-1">
          <input
            id="promo-code"
            v-model="draft"
            class="field money uppercase w-[220px]"
            :class="{ 'border-warn-fg': error }"
            :placeholder="$t('billing.promo.placeholder')"
            autocomplete="off"
            autocapitalize="characters"
            maxlength="30"
            :aria-invalid="!!error"
            aria-describedby="promo-error"
          >
          <span v-if="error" id="promo-error" class="text-[13px] text-warn-fg">{{ error }}</span>
        </div>
        <CoreButton type="submit" variant="ghost" :disabled="checking || !draft.trim()">{{ checking ? $t('billing.promo.checking') : $t('billing.promo.apply') }}</CoreButton>
      </form>
    </template>
  </div>
</template>

<style scoped>
.promo-toggle { display: inline-flex; align-items: center; gap: 7px; min-height: 40px; font-size: 14px; font-weight: 700; color: #0A4F55; text-decoration: underline; text-underline-offset: 3px; }
.promo-chip { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 8px 8px 14px; background: #fff; border-radius: 20px; font-size: 14px; box-shadow: inset 0 0 0 1.5px rgba(14, 110, 118, .35); }
.promo-x { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; border-radius: 999px; color: #5E6E71; }
.promo-x:hover { background: #F1ECDF; color: #10262B; }
</style>
