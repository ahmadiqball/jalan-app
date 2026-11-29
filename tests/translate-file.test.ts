import { describe, expect, it } from 'vitest'
import { buildExport, parseTranslateFile, planImport, type MapUnit } from '~/utils/translate-file'

const unit = (key: string, src: string, extra: Partial<MapUnit> = {}): MapUnit =>
  ({ key, section: 'Hari 1', label: key, src, status: 'missing', multiline: false, ...extra })
const units = [
  unit('intro', 'Lima hari di Lombok.'),
  unit('day.0.title', 'Langsung ke Gili Air', { status: 'done', en: { text: 'Straight to Gili Air', src: 'Langsung ke Gili Air' } }),
  unit('act.a1.tip', 'Beli tiket di loket resmi.', { status: 'stale', en: { text: 'Buy at the counter.', src: 'Beli tiket di loket.' } }),
  unit('name', 'Lombok 5 hari', { optional: true }),
]
const target = { type: 'rute' as const, ref: 'tpl-lombok-5', name: 'Lombok 5 hari' }

describe('export', () => {
  it('includes only texts that need English: missing (not optional) and changed', () => {
    const f = buildExport('rute', target.ref, target.name, units)
    expect(f.items.map((i) => i.key)).toEqual(['intro', 'act.a1.tip'])
    expect(f.items[0]).toMatchObject({ id: 'Lima hari di Lombok.', en: '' })
    expect(f.items[0]!.context).toContain('Hari 1')
  })
})

describe('parsing what the AI sends back', () => {
  const answer = (patch: (f: ReturnType<typeof buildExport>) => void) => {
    const f = buildExport('rute', target.ref, target.name, units)
    patch(f)
    return JSON.stringify(f, null, 2)
  }

  it('accepts JSON wrapped in a code fence with chatter around it', () => {
    const raw = 'Here is the translated file:\n```json\n' + answer((f) => { f.items[0]!.en = 'Five days in Lombok.' }) + '\n```\nLet me know if you need changes!'
    const r = parseTranslateFile(raw)
    expect('file' in r && r.file.items[0]!.en).toBe('Five days in Lombok.')
  })

  it('explains a cut-off answer and a file that is not ours', () => {
    expect(parseTranslateFile('{"kelana":"translate-v1","items":[{"key":')).toHaveProperty('error')
    expect(parseTranslateFile('{"hello":"world"}')).toMatchObject({ error: expect.stringContaining('bukan file terjemahan Kelana') })
    expect(parseTranslateFile('no json here')).toHaveProperty('error')
  })

  it('plans: new, update, empty, changed and unknown rows', () => {
    const raw = answer((f) => {
      f.items[0]!.en = 'Five days in Lombok.'
      f.items[1]!.en = 'Buy tickets at the official counter.'
      f.items.push({ key: 'act.gone.tip', context: '', id: 'x', en: 'x' })
    })
    const r = parseTranslateFile(raw)
    if (!('file' in r)) throw new Error('parse failed')
    const plan = planImport(r.file, units, target)
    if ('error' in plan) throw new Error(plan.error)
    expect(plan.counts).toMatchObject({ new: 1, update: 1, unknown: 1 })
    expect(plan.apply).toEqual([
      { key: 'intro', text: 'Five days in Lombok.', src: 'Lima hari di Lombok.' },
      { key: 'act.a1.tip', text: 'Buy tickets at the official counter.', src: 'Beli tiket di loket resmi.' },
    ])
  })

  it('skips English for Indonesian that was edited after the export', () => {
    const r = parseTranslateFile(answer((f) => { f.items[0]!.en = 'Five days in Lombok.' }))
    if (!('file' in r)) throw new Error('parse failed')
    const edited = units.map((u) => (u.key === 'intro' ? { ...u, src: 'Lima hari keliling Lombok.' } : u))
    const plan = planImport(r.file, edited, target)
    if ('error' in plan) throw new Error(plan.error)
    expect(plan.rows.find((x) => x.key === 'intro')!.status).toBe('changed')
    expect(plan.apply.find((x) => x.key === 'intro')).toBeUndefined()
  })

  it('refuses a file made for another route', () => {
    const r = parseTranslateFile(answer(() => {}))
    if (!('file' in r)) throw new Error('parse failed')
    expect(planImport(r.file, units, { type: 'rute', ref: 'tpl-bali-7', name: 'Bali 7 hari' })).toMatchObject({ error: expect.stringContaining('Lombok 5 hari') })
  })
})
