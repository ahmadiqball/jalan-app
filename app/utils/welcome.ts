/** How long after an account is created its first sign-in counts as "new". */
export const NEW_ACCOUNT_MS = 30 * 60_000

/**
 * True the first time a just-created account signs in on this device; remembered
 * afterwards, so the Panduan welcome shows once. `store` is localStorage in the app.
 */
export function welcomeOnce(userId: string, createdAt: string | undefined, store: Pick<Storage, 'getItem' | 'setItem'>, now = Date.now()): boolean {
  if (!createdAt || now - Date.parse(createdAt) >= NEW_ACCOUNT_MS) return false
  try {
    const k = `kelana-welcomed:${userId}`
    if (store.getItem(k)) return false
    store.setItem(k, '1')
  } catch { return false }
  return true
}
