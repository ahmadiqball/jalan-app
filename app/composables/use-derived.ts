import type { MaybeRefOrGetter } from 'vue'
import type { Trip } from '~/types/domain'
import {
  budgetSummary,
  categoryRows,
  donutStops,
  expenseLines,
  looseCategories,
  tripWarnings,
} from '~/utils/derive'
import { personalPackProgress } from '~/utils/packing'
import { defaultPayerId } from '#shared/utils/split'

/** Reactive derived data for a trip. Pass a ref/getter that yields the trip. */
export function useDerived(trip: MaybeRefOrGetter<Trip>) {
  const t = () => toValue(trip)
  // packing is per person: progress and "wajib belum dicentang" are the signed-in member's
  const session = useSessionStore()
  const me = () => defaultPayerId(t(), session.email)
  return {
    lines: computed(() => expenseLines(t())),
    budget: computed(() => budgetSummary(t())),
    categories: computed(() => categoryRows(t())),
    donut: computed(() => donutStops(t())),
    loose: computed(() => looseCategories(t())),
    packing: computed(() => personalPackProgress(t(), me())),
    warnings: computed(() => tripWarnings(t(), me())),
  }
}
