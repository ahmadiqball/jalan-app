import { defineStore } from 'pinia'

/**
 * Transient UI state — overlays, drafts, selection, toast. NOT persisted.
 * Route and active tab come from the URL, not here.
 */
export const useUiStore = defineStore('ui', () => {
  // selection
  const dayIdx = ref(2)
  const activityId = ref<string | null>(null)
  const homeFilter = ref<'Semua' | 'Sedang jalan' | 'Rencana'>('Semua')
  const openCat = ref<string | null>('Makan & minum')
  const openScope = ref<string | null>(null)

  // overlays
  const showNewTrip = ref(false)
  const showActForm = ref(false)
  const editOpen = ref(false)
  const shareOpen = ref(false)
  // "Siapa ikut": the full list, and the answer popup for one member
  const presenceOpen = ref(false)
  const answerFor = ref<string | null>(null)

  // toast
  const toast = ref<string | null>(null)
  /** optional button on the toast, e.g. "Batalkan" */
  const toastAction = ref<{ label: string; run: () => void } | null>(null)
  let toastTimer: ReturnType<typeof setTimeout> | undefined
  function flash(msg: string, action?: { label: string; run: () => void }) {
    toast.value = msg
    toastAction.value = action || null
    clearTimeout(toastTimer)
    // a toast with a button stays long enough to reach it
    toastTimer = setTimeout(() => { toast.value = null; toastAction.value = null }, action ? 6000 : 2200)
  }
  function runToastAction() {
    const a = toastAction.value
    toast.value = null
    toastAction.value = null
    clearTimeout(toastTimer)
    a?.run()
  }

  function selectActivity(id: string | null) {
    activityId.value = id
  }

  return {
    dayIdx, activityId, homeFilter, openCat, openScope,
    showNewTrip, showActForm, editOpen, shareOpen, presenceOpen, answerFor,
    toast, toastAction, flash, runToastAction, selectActivity,
  }
})
