import { describe, expect, it } from 'vitest'
import { appEnv, canDeleteAccount } from '../shared/utils/app-env'

describe('NUXT_PUBLIC_ENV', () => {
  it('reads development and staging, anything else is production', () => {
    expect(appEnv('development')).toBe('development')
    expect(appEnv('staging')).toBe('staging')
    for (const v of ['production', '', undefined, null, 'dev', 'Development', true]) expect(appEnv(v)).toBe('production')
  })
  it('allows deleting an account only outside production', () => {
    expect(canDeleteAccount('development')).toBe(true)
    expect(canDeleteAccount('staging')).toBe(true)
    expect(canDeleteAccount('production')).toBe(false)
    expect(canDeleteAccount(undefined)).toBe(false)
  })
})
