<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { rp } from '~/utils/format'
import { expenseLines } from '~/utils/derive'
import { joinReviewOf } from '#shared/utils/split'

/**
 * Someone joined after expenses were recorded: those expenses stay with the
 * people who were there until an owner/editor answers whether to share them
 * with the newcomers (all, some, or none). The newcomer only sees a wait note.
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ trip: Trip; meId: string }>()
const trips = useTripsStore()
const session = useSessionStore()
const { flash } = useToast()
const { t } = useI18n()
const { canEdit } = useTripAccess()
const { firstName, nameList } = useMemberNames(() => props.trip, () => props.meId)

const review = computed(() => joinReviewOf(props.trip))
const lineById = computed(() => Object.fromEntries(expenseLines(props.trip).map((l) => [l.id, l])))
const joinNames = computed(() => nameList((review.value?.members || []).map((m) => m.name.split(' ')[0] || m.name)))
// the people who joined don't decide what they'll owe; owner/editors do
const iJoined = computed(() => !!review.value?.members.some((m) => m.email && m.email.toLowerCase() === (session.email || '').toLowerCase()))
const canAnswer = computed(() => canEdit(props.trip) && !iJoined.value)
const ownerFirst = computed(() => (props.trip.members.find((m) => m.role === 'Pemilik')?.name || '').split(' ')[0] || '')

const pickOpen = ref(false)
const picked = ref(new Set<string>())
function openPick() {
  picked.value = new Set(review.value?.lines.map((l) => l.id))
  pickOpen.value = true
}
function togglePick(id: string) {
  if (!picked.value.delete(id)) picked.value.add(id)
}
function answerJoin(include: string[], msg: string) {
  trips.answerJoinReview(props.trip.id, include)
  pickOpen.value = false
  flash(t(msg))
}
</script>

<template>
  <section v-if="review" v-bind="$attrs" class="card border-teal-600/40 bg-teal-100/40 px-4 md:px-5 py-4" aria-labelledby="join-h">
    <div class="flex items-start gap-3">
      <i class="i-lucide-user-plus text-teal-700 text-[18px] shrink-0 mt-[2px]" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <h3 id="join-h" class="text-[15px] font-700 leading-snug">{{ iJoined ? $t('app.expenses.joinTitleMe') : $t('app.expenses.joinTitle', { names: joinNames }) }}</h3>
        <p class="text-[13px] text-ink-2 leading-[1.5] mt-1">
          <template v-if="canAnswer">{{ $t('app.expenses.joinBody', { n: review.lines.length, names: joinNames, amount: rp(review.total) }, review.lines.length) }}</template>
          <template v-else-if="iJoined">{{ $t('app.expenses.joinWaitMe', { n: review.lines.length, owner: ownerFirst }, review.lines.length) }}</template>
          <template v-else>{{ $t('app.expenses.joinWait', { owner: ownerFirst }) }}</template>
        </p>
      </div>
    </div>
    <div v-if="canAnswer" class="flex flex-wrap items-center gap-2 mt-3 pl-[30px]">
      <CoreButton variant="primary" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="answerJoin(review.lines.map((l) => l.id), 'app.expenses.joinDoneAll')">{{ $t('app.expenses.joinAll') }}</CoreButton>
      <CoreButton variant="ghost" class="!min-h-11 !px-4 !py-2 !text-[14px]" @click="openPick">{{ $t('app.expenses.joinPick') }}</CoreButton>
      <button type="button" class="min-h-11 px-3 rounded-pill text-[14px] font-600 text-ink-2 transition-colors hover:bg-sand-100" @click="answerJoin([], 'app.expenses.joinDoneNone')">{{ $t('app.expenses.joinNone') }}</button>
    </div>
  </section>

  <!-- pick which older expenses the newcomers share -->
  <CoreDialog v-if="review" v-model:open="pickOpen" side="center" :width="460" :title="$t('app.expenses.joinPickTitle')">
    <p class="text-[13px] text-muted mb-1">{{ $t('app.expenses.joinPickHint', { names: joinNames }) }}</p>
    <ul>
      <li v-for="l in review.lines" :key="l.id" class="border-b border-sand-line last:border-0">
        <label class="flex items-center gap-3 min-h-14 py-2 cursor-pointer">
          <CoreCheckbox :model-value="picked.has(l.id)" @update:model-value="togglePick(l.id)" />
          <div class="flex-1 min-w-0">
            <div class="text-[14px] font-600 truncate">{{ lineById[l.id]?.title }}</div>
            <div class="text-[12px] text-muted truncate mt-1">
              {{ trip.days[lineById[l.id]?.dayIdx ?? 0]?.date }} · {{ $t('app.expenses.joinBefore', { names: nameList(l.sharers.map(firstName)) }) }}
            </div>
          </div>
          <span class="money text-[14px] font-600 shrink-0">{{ rp(l.amount) }}</span>
        </label>
      </li>
    </ul>
    <template #footer>
      <div class="flex justify-end gap-3">
        <CoreButton variant="ghost" class="!px-4 !py-[10px] !text-[14px]" @click="pickOpen = false">{{ $t('app.expenses.cancel') }}</CoreButton>
        <CoreButton variant="primary" class="!px-5 !py-[10px] !text-[14px]" @click="answerJoin([...picked], 'app.expenses.joinDonePick')">{{ $t('app.expenses.joinSave', { n: picked.size }) }}</CoreButton>
      </div>
    </template>
  </CoreDialog>
</template>
