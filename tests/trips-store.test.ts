import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as vue from 'vue'
import type { Trip } from '~/types/domain'

// Nuxt auto-imports these; the store file relies on them as globals
vi.stubGlobal('ref', vue.ref)
vi.stubGlobal('computed', vue.computed)
vi.stubGlobal('toRaw', vue.toRaw)
const { useTripsStore } = await import('~/stores/trips')

describe('editing a Rute Kelana route', () => {
  beforeEach(() => setActivePinia(createPinia()))

  function routeWithReasons() {
    const trips = useTripsStore()
    const id = trips.addTemplate()
    trips.updateTrip(id, { story: { slug: 'lombok', reasons: ['Gili dulu', 'Lalu Sembalun'] } })
    return { trips, id }
  }

  it('can be published after its story was edited by spreading the stored one', () => {
    const { trips, id } = routeWithReasons()
    // what the editor does on Tayangkan: settle the slug, then flip the flag
    trips.updateTrip(id, { story: { ...trips.byId(id)!.story, slug: 'lombok-7-hari' } })
    trips.updateTrip(id, { published: true })
    expect(trips.byId(id)).toMatchObject({ published: true, story: { slug: 'lombok-7-hari', reasons: ['Gili dulu', 'Lalu Sembalun'] } })
  })

  it('never stores a reactive proxy inside a trip', () => {
    const { trips, id } = routeWithReasons()
    trips.updateTrip(id, { story: { ...trips.byId(id)!.story } })
    expect(() => structuredClone(vue.toRaw(trips.byId(id) as Trip))).not.toThrow()
  })
})
