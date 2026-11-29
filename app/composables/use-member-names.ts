import type { Trip } from '~/types/domain'

/** How the split-bill screens name people: "Kamu" for me, first names otherwise. */
export function useMemberNames(trip: () => Trip, meId: () => string) {
  const { t } = useI18n()
  const memberName = (id: string) => trip().members.find((m) => m.id === id)?.name || ''
  const firstName = (id: string) => (id === meId() ? t('app.expenses.you') : memberName(id).split(' ')[0] || '')
  /** "Aldo" · "Aldo dan Aldi" · "Aldo, Aldi, dan Budi" */
  function nameList(names: string[]): string {
    if (names.length < 2) return names[0] || ''
    return `${names.slice(0, -1).join(', ')} ${t('app.expenses.and')} ${names[names.length - 1]}`
  }
  return { memberName, firstName, nameList }
}
