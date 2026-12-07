<script setup lang="ts">
import type { Trip } from '~/types/domain'
import { usesAnswers } from '#shared/utils/presence'

/** Mounts the "Siapa ikut" list and the answer popup once per trip page, and
 *  asks the signed-in member "Kamu ikut?" when the trip collects answers and
 *  they haven't answered ("Nanti saja" holds it for this browser session). */
const props = defineProps<{ trip: Trip }>()
const ui = useUiStore()
const { me } = usePresence(() => props.trip)

const answerOpen = computed({
  get: () => !!ui.answerFor,
  set: (v) => { if (!v) ui.answerFor = null },
})
const asked = ref(false)
const laterKey = computed(() => 'ask-later:' + props.trip.id)
function isLater() {
  try { return sessionStorage.getItem(laterKey.value) === '1' } catch { return false }
}
function later() {
  try { sessionStorage.setItem(laterKey.value, '1') } catch { /* private mode */ }
}
const autoAsk = computed(() => !!me.value && !me.value.rsvp && props.trip.status !== 'template' && props.trip.members.length > 1 && usesAnswers(props.trip))
watch(autoAsk, (v) => {
  if (!v || asked.value || ui.answerFor || isLater()) return
  asked.value = true
  ui.answerFor = me.value!.id
}, { immediate: true })
// closing the auto-asked popup without answering counts as "Nanti saja"
watch(() => ui.answerFor, (v, old) => { if (!v && old && old === me.value?.id && !me.value?.rsvp) later() })
</script>

<template>
  <PresenceList v-model:open="ui.presenceOpen" :trip="trip" />
  <PresenceAnswer
    v-if="ui.answerFor"
    v-model:open="answerOpen"
    :trip="trip"
    :member-id="ui.answerFor"
    :later="ui.answerFor === me?.id && !me?.rsvp"
    @later="later"
  />
</template>
