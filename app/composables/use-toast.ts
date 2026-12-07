import { useUiStore } from '~/stores/ui'

/** Thin wrapper over the ui store's toast. `flash(msg)` shows a 2200ms toast; with an action (e.g. Batalkan) it stays 6s. */
export function useToast() {
  const ui = useUiStore()
  return {
    flash: (msg: string, action?: { label: string; run: () => void }) => ui.flash(msg, action),
    toast: computed(() => ui.toast),
  }
}
