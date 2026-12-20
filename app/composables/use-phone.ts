/**
 * True on phone-sized screens (under 768px, Tailwind/Uno `md`). On phones every
 * dropdown, select and menu opens as a bottom sheet instead of a popup.
 *
 * Always false on the server and during hydration (the server renders the
 * laptop markup), then set on the first mount, so hydration never mismatches.
 * Components created later read the real value straight away.
 */
const phone = ref(false)
let bound = false

export function usePhone() {
  if (import.meta.client && !bound) {
    onMounted(() => {
      if (bound) return
      bound = true
      const mq = window.matchMedia('(max-width: 767px)')
      phone.value = mq.matches
      mq.addEventListener('change', (e) => { phone.value = e.matches })
    })
  }
  return phone
}
