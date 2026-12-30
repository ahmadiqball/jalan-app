<script setup lang="ts">
import type { MemberRole, Trip } from '~/types/domain'
import { emailProblem } from '~/utils/members'
import { rp } from '~/utils/format'
import { budgetSummary } from '~/utils/derive'

const props = defineProps<{ trip: Trip }>()
const trips = useTripsStore()
const { flash } = useToast()
const { ensureLink, joinUrl, waUrl } = useInvite()
const { isOwner, canEdit } = useTripAccess()

// only the owner may revoke access or change roles
const canManage = computed(() => isOwner(props.trip))
// viewers can't invite anyone
const canInvite = computed(() => canEdit(props.trip))

// aktif = has an email and has opened the trip; menunggu = email added, not opened yet
const activeCount = computed(() => props.trip.members.filter((m) => m.email?.trim() && m.status === 'aktif').length)
const pendingCount = computed(() => props.trip.members.filter((m) => m.email?.trim() && m.status === 'menunggu').length)
const perPerson = computed(() => budgetSummary(props.trip).perPerson)

const noEmailCount = computed(() => props.trip.members.filter((m) => !m.email?.trim()).length)

// The trip link only opens the trip for people already on this list (by email);
// it never adds anyone. Members can share it with the people they've added.
const link = ref('')
const copied = ref(false)
async function makeLink(quiet = false) {
  try {
    const shareId = await ensureLink(props.trip.id)
    link.value = joinUrl(shareId)
  } catch (e) {
    if (quiet) return
    const err = e as { statusCode?: number; data?: { statusMessage?: string; message?: string } }
    flash(err.statusCode === 403 ? 'Link trip belum dibuat. Minta pemilik trip membuka tab Anggota.' : 'Gagal membuat link. Coba lagi.')
  }
}
async function copyLink() {
  if (!import.meta.client) return
  if (!link.value) await makeLink()
  if (!link.value) return
  try {
    await navigator.clipboard.writeText(link.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 1600)
  } catch {
    flash('Gagal menyalin. Salin link-nya secara manual.')
  }
}
const whatsapp = computed(() => (link.value ? waUrl(link.value, props.trip.name) : '#'))

// add a person: a name, optionally an email (the email is what gives access)
const addOpen = ref(false)
const newName = ref('')
const newEmail = ref('')
const newRole = ref<MemberRole>('Bisa ubah')
const addError = ref('')
function addPerson() {
  const name = newName.value.trim()
  const email = newEmail.value.trim().toLowerCase()
  addError.value = ''
  if (!name) { addError.value = 'Isi namanya dulu.'; return }
  const problem = emailProblem(props.trip, email)
  if (problem) { addError.value = problem; return }
  trips.addMember(props.trip.id, { name, email, role: newRole.value, status: email ? 'menunggu' : 'aktif' })
  flash(email ? `${name} ditambahkan. Dia bisa membuka trip ini setelah masuk dengan email itu.` : `${name} ditambahkan`)
  newName.value = ''
  newEmail.value = ''
  addOpen.value = false
}

const { canAddMember } = useSubscription()
const { promptMemberLimit } = useMemberLimit()
function openInvite() {
  if (!canAddMember(props.trip)) return promptMemberLimit()
  addOpen.value = true
}

watch(addOpen, (o) => { if (o) { addError.value = ''; newRole.value = 'Bisa ubah' } })
onMounted(() => { if (canInvite.value) makeLink(true) })
</script>

<template>
  <div class="flex flex-wrap gap-5">
    <div class="flex-1 min-w-0 flex flex-col gap-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <div class="font-display text-[24px] font-600">Anggota trip</div>
          <div class="text-[14px] text-muted mt-[3px]">
            {{ activeCount }} aktif<span v-if="pendingCount"> · {{ pendingCount }} menunggu</span><span v-if="noEmailCount"> · {{ noEmailCount }} belum diundang</span>
          </div>
        </div>
        <CoreButton v-if="canInvite" variant="primary" class="!px-[16px] !py-[10px] !text-[14px] shrink-0" @click="openInvite">
          <i class="i-lucide-user-plus" aria-hidden="true" /> Tambah orang
        </CoreButton>
      </div>
      <div class="flat">
        <MembersRow v-for="m in trip.members" :key="m.id" :member="m" :trip-id="trip.id" :can-manage="canManage" :can-invite="canInvite" />
      </div>
    </div>

    <div class="w-full lg:w-[340px] lg:shrink-0 flex flex-col gap-4">
      <div v-if="canInvite" class="flat text-[14px] text-ink-2 leading-[1.5] flex flex-col gap-3">
        <div>
          <div class="font-600 text-ink mb-1">Link trip</div>
          <p>Kirim ke orang yang emailnya sudah ada di daftar. Hanya mereka yang bisa membuka trip ini lewat link; orang lain akan ditolak.</p>
        </div>
        <div class="flex gap-2">
          <CoreButton variant="ghost" class="flex-1 !py-[10px] !text-[14px]" @click="copyLink">
            <i class="text-[16px]" :class="copied ? 'i-lucide-check text-teal-600' : 'i-lucide-copy'" aria-hidden="true" />
            {{ copied ? 'Tersalin' : 'Salin link' }}
          </CoreButton>
          <a :href="whatsapp" target="_blank" rel="noopener" class="flex-1" :class="!link && 'pointer-events-none opacity-50'">
            <CoreButton variant="teal" block class="!py-[10px] !text-[14px]"><i class="i-lucide-send text-[16px]" aria-hidden="true" /> WhatsApp</CoreButton>
          </a>
        </div>
      </div>
      <div class="flat text-[14px] text-ink-2 leading-[1.5]">
        <div class="font-600 text-ink mb-1">Biaya per orang</div>
        <p>Rata-rata <span class="money font-600">{{ rp(perPerson) }}</span> per orang dari total terpakai, untuk {{ trip.people }} orang. Bagian tiap orang sesuai peserta aktivitasnya ada di Pengeluaran, tampilan Orang.</p>
        <p class="mt-2"><span class="font-600">Bisa ubah</span> boleh menambah aktivitas dan pengeluaran. <span class="font-600">Hanya lihat</span> hanya bisa membaca rencana.</p>
      </div>
    </div>

    <!-- add a person -->
    <CoreDialog v-if="canInvite" v-model:open="addOpen" side="center" :width="440" title="Tambah orang">
      <form class="flex flex-col gap-4" novalidate @submit.prevent="addPerson">
        <label class="flex flex-col gap-[7px]">
          <span class="text-[12px] font-600 text-ink-2">Nama</span>
          <CoreInput v-model="newName" placeholder="mis. Budi" />
        </label>
        <label class="flex flex-col gap-[7px]">
          <span class="text-[12px] font-600 text-ink-2">Email (opsional)</span>
          <CoreInput v-model="newEmail" type="email" placeholder="email@contoh.com" />
          <span class="text-[12px] text-muted">Dengan email, dia bisa membuka trip ini setelah masuk ke Kelana. Tanpa email, dia tetap bisa diatur di hari, kendaraan, dan pengeluaran; emailnya bisa ditambah nanti.</span>
        </label>
        <label class="flex flex-col gap-[7px]">
          <span class="text-[12px] font-600 text-ink-2">Peran</span>
          <CoreSelect v-model="newRole" :options="['Bisa ubah', 'Hanya lihat']" />
        </label>
        <p v-if="addError" class="text-[13px] font-600 text-warn-fg" role="alert">{{ addError }}</p>
        <CoreButton type="submit" variant="primary" block>Tambah</CoreButton>
      </form>
    </CoreDialog>
  </div>
</template>
