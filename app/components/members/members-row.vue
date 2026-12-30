<script setup lang="ts">
import type { Member } from '~/types/domain'

import { emailProblem } from '~/utils/members'

const props = withDefaults(defineProps<{ member: Member; tripId: string; canManage?: boolean; canInvite?: boolean }>(), {
  canManage: false,
  canInvite: false,
})
const trips = useTripsStore()
const { flash } = useToast()
const { confirm } = useConfirm()
const { t } = useI18n()

async function revoke() {
  const ok = await confirm({
    title: t('confirm.revokeTitle'),
    message: t('confirm.revokeMsg', { name: props.member.name }),
    confirmLabel: t('confirm.revokeCta'),
    danger: true,
  })
  if (!ok) return
  trips.removeMember(props.tripId, props.member.id)
  flash('Anggota dikeluarkan')
}

const isOwner = computed(() => props.member.role === 'Pemilik')
const noEmail = computed(() => !props.member.email?.trim())
const isPending = computed(() => !noEmail.value && props.member.status === 'menunggu')

// invite someone added by name: give them an email (that's their access)
const inviteOpen = ref(false)
const email = ref('')
const emailError = ref('')
watch(inviteOpen, (o) => { if (o) { email.value = ''; emailError.value = '' } })
function invite() {
  const e = email.value.trim().toLowerCase()
  const trip = trips.byId(props.tripId)
  if (!trip) return
  emailError.value = e ? emailProblem(trip, e, props.member.id) : 'Isi emailnya dulu.'
  if (emailError.value) return
  trips.setMemberEmail(props.tripId, props.member.id, e)
  inviteOpen.value = false
  flash(`${props.member.name} diundang. Kirim link trip supaya dia tahu.`)
}

// send the trip link to someone already invited (copy, or the phone's share sheet)
const { ensureLink, joinUrl } = useInvite()
async function sendLink() {
  if (!import.meta.client) return
  let url = ''
  try { url = joinUrl(await ensureLink(props.tripId)) } catch (e) {
    return flash((e as { statusCode?: number }).statusCode === 403 ? 'Link trip belum dibuat. Minta pemilik trip membuka tab Anggota.' : 'Gagal membuat link. Coba lagi.')
  }
  const trip = trips.byId(props.tripId)
  if (navigator.share) {
    try { await navigator.share({ title: trip?.name, text: `Yuk buka rencana trip "${trip?.name}" di Kelana`, url }) } catch { /* dismissed */ }
    return
  }
  try { await navigator.clipboard.writeText(url); flash(`Link disalin. Kirim ke ${props.member.name}.`) } catch { flash('Gagal menyalin link.') }
}

const role = computed({
  get: () => props.member.role,
  set: (v: string) => trips.setMemberRole(props.tripId, props.member.id, v as Member['role']),
})
</script>

<template>
  <div class="flex items-center gap-3 py-[12px] border-b border-sand-100 last:border-0">
    <CoreAvatar :name="member.name" :size="40" />
    <div class="flex-1 min-w-0">
      <div class="text-[14px] font-700 truncate">{{ member.name }}</div>
      <div class="flex items-center gap-[6px] min-w-0 mt-[2px]">
        <span v-if="noEmail" class="badge bg-sand-100 text-ink-2">Belum diundang</span>
        <span v-else-if="isPending" class="badge bg-sand-100 text-warn-fg2">Menunggu</span>
        <span v-else class="badge bg-teal-100 text-teal-700">Aktif</span>
        <span v-if="!noEmail" class="text-[12px] text-muted truncate">{{ member.email }}</span>
      </div>
      <button v-if="canInvite && noEmail" class="row-act" @click="inviteOpen = true"><i class="i-lucide-mail-plus text-[14px]" aria-hidden="true" /> Undang</button>
      <button v-else-if="canInvite && isPending" class="row-act" @click="sendLink"><i class="i-lucide-send text-[14px]" aria-hidden="true" /> Kirim link</button>
    </div>

    <span v-if="isOwner" class="rounded-pill bg-teal-100 text-teal-700 px-[13px] py-[7px] text-[12px] font-700 shrink-0">Pemilik</span>
    <!-- owner-only management: change role / revoke access -->
    <template v-else-if="canManage">
      <CoreSelect v-model="role" :options="['Bisa ubah', 'Hanya lihat']" small />
      <button
        class="w-[28px] h-[28px] rounded-full text-muted hover:text-warn-fg hover:bg-warn-bg flex items-center justify-center shrink-0"
        title="Keluarkan"
        @click="revoke"
      >
        <i class="i-lucide-x text-[16px]" />
      </button>
    </template>
    <!-- everyone else sees the role read-only -->
    <span v-else class="rounded-pill bg-sand-100 text-ink-2 px-[13px] py-[7px] text-[12px] font-700 shrink-0">{{ member.role }}</span>

    <CoreDialog v-if="canInvite && noEmail" v-model:open="inviteOpen" side="center" :width="400" :title="`Undang ${member.name}`">
      <form class="flex flex-col gap-3" novalidate @submit.prevent="invite">
        <label class="flex flex-col gap-[7px]">
          <span class="text-[12px] font-600 text-ink-2">Email {{ member.name }}</span>
          <CoreInput v-model="email" type="email" placeholder="email@contoh.com" />
          <span class="text-[12px] text-muted">Setelah masuk ke Kelana dengan email ini, trip muncul di Berandanya. Hari, kendaraan, dan pengeluaran yang sudah atas namanya tetap miliknya.</span>
        </label>
        <p v-if="emailError" class="text-[13px] font-600 text-warn-fg" role="alert">{{ emailError }}</p>
        <CoreButton type="submit" variant="primary" block>Undang</CoreButton>
      </form>
    </CoreDialog>
  </div>
</template>

<style scoped>
.badge { flex-shrink: 0; border-radius: 999px; padding: 2px 8px; font-size: 12px; font-weight: 700; }
.row-act { display: inline-flex; align-items: center; gap: 4px; margin-top: 2px; min-height: 32px; font-size: 13px; font-weight: 600; color: var(--c-teal-600, #0E6E76); }
.row-act:hover { text-decoration: underline; }
</style>
