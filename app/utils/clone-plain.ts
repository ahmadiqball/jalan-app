import { toRaw } from 'vue'

/**
 * Deep copy of plain data, with Vue's reactive proxies unwrapped at every
 * level. `structuredClone(toRaw(x))` only unwraps the top, so a proxy further
 * in (from spreading a store object, e.g. `{ ...trip.story }`) makes it throw
 * DataCloneError.
 */
export function clonePlain<T>(value: T): T {
  const raw = toRaw(value) as unknown
  if (Array.isArray(raw)) return raw.map((v) => clonePlain(v)) as T
  if (raw && typeof raw === 'object') {
    const proto = Object.getPrototypeOf(raw)
    if (proto !== Object.prototype && proto !== null) return structuredClone(raw) as T
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, clonePlain(v)])) as T
  }
  return raw as T
}
