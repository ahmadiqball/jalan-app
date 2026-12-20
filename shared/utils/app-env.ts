/** Where this copy of Kelana runs, from NUXT_PUBLIC_ENV. Unset or unknown counts as production. */
export type AppEnv = 'development' | 'staging' | 'production'

export function appEnv(raw: unknown): AppEnv {
  return raw === 'development' || raw === 'staging' ? raw : 'production'
}

/** Self-service account deletion: only outside production. */
export const canDeleteAccount = (raw: unknown) => appEnv(raw) !== 'production'
