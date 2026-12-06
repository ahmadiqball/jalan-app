import { describe, expect, it } from 'vitest'
import { MAX_IMAGE_BYTES, formatMb, tooBigMessage } from '../shared/utils/upload'

describe('image upload limit', () => {
  it('stays under Vercel\'s 4.5 MB request cap', () => {
    expect(MAX_IMAGE_BYTES).toBeLessThanOrEqual(4.5 * 1024 * 1024)
  })
  it('formats sizes the Indonesian way', () => {
    expect(formatMb(6_234_112)).toBe('6,2 MB')
    expect(formatMb(4_500_000)).toBe('4,5 MB')
  })
  it('names the file, its size and the limit', () => {
    const m = tooBigMessage('pantai.jpg', 6_234_112)
    expect(m).toContain('pantai.jpg')
    expect(m).toContain('6,2 MB')
    expect(m).toContain('4,5 MB')
  })
})
