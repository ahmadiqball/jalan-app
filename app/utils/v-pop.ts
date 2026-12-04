import type { Directive } from 'vue'

/**
 * `v-pop`: the element drops in (like a photo being pinned) the first time it
 * scrolls into view. Stagger with a `--d` delay on the element. The landing's
 * global styles define `.pop` / `.is-in`. Reduced motion: shown at once.
 */
let io: IntersectionObserver | null = null
function observer() {
  return (io ??= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue
      e.target.classList.add('is-in')
      io!.unobserve(e.target)
    }
  }, { rootMargin: '0px 0px -10% 0px' }))
}

export const vPop: Directive<HTMLElement> = {
  mounted(el) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.classList.add('pop')
    observer().observe(el)
  },
  unmounted(el) { io?.unobserve(el) },
}
