import { describe, expect, it } from 'vitest'
import { welcomeOnce } from '../app/utils/welcome'

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
const now = Date.parse('2026-12-20T10:00:00Z')

describe('welcomeOnce', () => {
  it('a new account is welcomed once on this device', () => {
    const s = mem()
    expect(welcomeOnce('u1', '2026-12-20T09:58:00Z', s, now)).toBe(true)
    expect(welcomeOnce('u1', '2026-12-20T09:58:00Z', s, now)).toBe(false)
    expect(welcomeOnce('u2', '2026-12-20T09:59:00Z', s, now)).toBe(true)
  })
  it('an older account or a missing date is never welcomed', () => {
    const s = mem()
    expect(welcomeOnce('u1', '2026-12-20T09:29:00Z', s, now)).toBe(false)
    expect(welcomeOnce('u1', undefined, s, now)).toBe(false)
  })
  it('blocked storage means no welcome, not an error', () => {
    const s = { getItem: () => { throw new Error('blocked') }, setItem: () => {} }
    expect(welcomeOnce('u1', '2026-12-20T09:58:00Z', s, now)).toBe(false)
  })
})
