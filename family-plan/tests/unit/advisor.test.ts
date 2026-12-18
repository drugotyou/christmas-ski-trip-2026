import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { astonAlone, concierge, cutList, dayAdvice, dressFor, replan, type Ctx } from '../../src/advisor/engine'
import { findConflicts } from '../../src/lib/timeline'
import type { Day, Doc } from '../../src/sync/types'
import { demoSeed, DEMO_DAY_1, DEMO_DAY_2 } from '../fixtures/demo-seed'

function ctxOf(seed: Doc[]): Ctx {
  const of = (k: string) => seed.filter((d) => d.kind === k)
  return {
    trip: seed.find((d) => d.id === 'trip')!.data,
    days: of('day').map((d) => d.data as Day).sort((a, b) => a.date.localeCompare(b.date)),
    rests: Object.fromEntries(of('rest').map((d) => [d.id, d.data])),
    acts: Object.fromEntries(of('act').map((d) => [d.id, d.data])),
    guides: of('guide').map((d) => ({ ...d.data, id: d.id })),
    costs: of('cost').map((d) => ({ ...d.data, id: d.id })),
    books: of('book').map((d) => ({ id: d.id.slice(5), book: d.data, status: d.data.status ?? 'tobook' })),
    keys: { minor: of('person').find((p) => p.data.minor)?.id.slice(7) ?? 'brother', mum: 'mum' },
  }
}
const ctx = ctxOf(demoSeed())
const d1 = ctx.days.find((d) => d.date === DEMO_DAY_1)!
const d2 = ctx.days.find((d) => d.date === DEMO_DAY_2)!
const NO_DASH = /[\u2013\u2014]/

describe('daily advice', () => {
  const a = dayAdvice(d1, ctx)
  it('builds the plan from the live timeline', () => {
    expect(a.lines[0].title).toBe('Best plan')
    expect(a.lines[0].text).toContain('Leave the chalet at 08:45')
    expect(a.lines[0].text).toContain("Mum's lesson at 12:00")
    expect(a.lines.find((l) => l.title.startsWith('Lunch'))!.text).toContain('Chalet du Lac')
    expect(a.lines.find((l) => l.title.startsWith('Dinner'))!.text).toContain('Leave by 19:20')
  })
  it('lists what is still to book and reminds about the sober driver and the last lift', () => {
    expect(a.todo.map((t) => t.id).sort()).toEqual(['dinner-1', 'passes'])
    expect(a.lines.some((l) => l.title === 'Sober driver')).toBe(true)
    expect(a.lines.some((l) => l.title === 'Last lift')).toBe(true)
    expect(a.lines.some((l) => l.title === 'Found in research')).toBe(true)
  })
  it('never uses long dashes in what it says', () => {
    for (const l of a.lines) expect(`${l.title} ${l.text}`).not.toMatch(NO_DASH)
  })
  it('picks clothes from what is on the day', () => {
    expect(dressFor(d1, ctx)).toEqual(['guide:dress-ski', 'guide:dress-apres-terrace', 'guide:dress-dinner-village'])
  })
})

describe('money not landed', () => {
  it('lists every booking that waits for the money, with a cheaper swap', () => {
    const cuts = cutList(ctx)
    expect(cuts.map((c) => c.key)).toContain('dinner-1')
    expect(cuts.find((c) => c.key === 'dinner-1')!.swap).toBe('Swap to Chalet du Lac')
    expect(cuts.find((c) => c.key === 'dinner')!.swap).toBe('Leave it out')
  })
  it('drops bookings that were already cancelled', () => {
    const c2 = { ...ctx, books: ctx.books.map((b) => (b.id === 'dinner-1' ? { ...b, status: 'cancelled' as const } : b)) }
    expect(cutList(c2).some((c) => c.key === 'dinner-1')).toBe(false)
  })
})

describe('one tap replans', () => {
  it('Mum tired: the lesson comes off and the booking is listed to cancel', () => {
    const p = replan(d1, 'mum-tired', { ...ctx, books: [...ctx.books, { id: 'lesson-1', book: { title: 'Mum lesson', cat: 'lesson', date: DEMO_DAY_1 }, status: 'tobook' }] })
    expect(p.changed).toBe(true)
    expect(p.blocks.some((b) => b.type === 'lesson')).toBe(false)
    expect(p.blocks.find((b) => b.id === 'a-lesson')!.title).toMatch(/Mum: slow morning/)
    expect(p.cancel.map((c) => c.bookId)).toEqual(['lesson-1'])
    expect(p.lines.join(' ')).toMatch(/12:00 lesson comes off/)
  })
  it('Brother tired: après comes off, home earlier, dinner stays', () => {
    const p = replan(d1, 'brother-tired', ctx)
    expect(p.blocks.some((b) => b.id === 'a-apres')).toBe(false)
    expect(p.blocks.find((b) => b.id === 'a-home')!.start).toBe(16 * 60 + 30)
    expect(p.blocks.find((b) => b.id === 'a-dinner')!.start).toBe(19 * 60 + 30)
    expect(findConflicts({ blocks: p.blocks, lastLift: null }).filter((c) => c.kind !== 'nolift')).toEqual([])
  })
  it('Snow storm: earlier start, sheltered lunch and après, far skiing stays low', () => {
    const p = replan(d1, 'storm', ctx)
    expect(p.blocks.find((b) => b.id === 'a-wake')!.start).toBe(7 * 60 + 10)
    expect(p.blocks.find((b) => b.id === 'a-drive')!.start).toBe(8 * 60 + 25)
    expect(p.blocks.find((b) => b.id === 'a-ski')!.start).toBe(9 * 60 + 15)
    expect(p.blocks.find((b) => b.id === 'a-lunch')!.restId).toBe('rest:grange')
    expect(p.blocks.find((b) => b.id === 'a-apres')!.actId).toBe('act:pool')
    const far = replan(d2, 'storm', ctx)
    expect(far.blocks.find((b) => b.id === 'b-ski')!.title).toBe('Stay low: Courchevel and La Tania trees')
    expect(far.blocks.find((b) => b.id === 'b-ski')!.tags).toEqual(['lift'])
  })
  it('Link lift closed: skiers stay in the home valley', () => {
    const p = replan(d2, 'lift-closed', ctx)
    expect(p.blocks.find((b) => b.id === 'b-ski')!.title).toMatch(/link lift closed/)
    expect(p.changed).toBe(true)
    const none = replan(d1, 'lift-closed', ctx)
    expect(none.changed).toBe(false)
    expect(none.lines.join(' ')).toMatch(/Nothing in this day needs a link lift/)
  })
  it('never invents anything silently: every proposal explains itself without long dashes', () => {
    for (const k of ['mum-tired', 'brother-tired', 'storm', 'lift-closed'] as const) {
      const p = replan(d1, k, ctx)
      expect(p.lines.length).toBeGreaterThan(0)
      expect(p.lines.join(' ')).not.toMatch(NO_DASH)
    }
  })
})

describe('concierge', () => {
  it('answers from the saved research, with sources', () => {
    const a = concierge('Fondue tonight', ctx, DEMO_DAY_1)
    expect(a[0].title).toContain('La Grange')
    expect(a[0].src?.length).toBeGreaterThan(0)
    expect(a[0].add).toEqual({ kind: 'rest', id: 'rest:grange' })
  })
  it('knows where the dog can come and what suits everyone', () => {
    expect(concierge('where can the dog come', ctx).some((x) => x.title.includes('Chalet du Lac'))).toBe(true)
    expect(concierge('party', ctx).some((x) => x.title.includes('Marmot'))).toBe(true)
  })
  it('marks adults only options and does not offer weather it cannot know', () => {
    const late = concierge('late night club', ctx).find((x) => x.title.includes('Late club'))!
    expect(late.tone).toBe('warn')
    expect(late.text).toMatch(/Adults only/)
    const w = concierge('snow storm', ctx)[0]
    expect(w.text).toMatch(/does not show live weather/)
  })
  it('says nothing rather than guess when the research has no match', () => {
    expect(concierge('zzzz qqqq', ctx)).toEqual([])
  })
})

describe('Aston', () => {
  it('measures how long the dog would be alone', () => {
    const a = astonAlone(d1)!
    expect(a.from).toBe(8 * 60 + 45)
    expect(a.min).toBeGreaterThan(8 * 60)
  })
})

// The real trip is private and not in the repository. When it is present locally, check it too.
const REAL = 'seed-private/seed.json'
describe.skipIf(!existsSync(REAL))('the real trip seed', () => {
  const seed: Doc[] = existsSync(REAL) ? JSON.parse(readFileSync(REAL, 'utf8')) : []
  const real = existsSync(REAL) ? ctxOf(seed) : ctx
  it('has eight days and no long dashes anywhere', () => {
    expect(real.days).toHaveLength(8)
    expect(JSON.stringify(seed)).not.toMatch(NO_DASH)
  })
  it('gives advice and four replans for every day without throwing', () => {
    for (const d of real.days) {
      const a = dayAdvice(d, real)
      expect(a.lines.length).toBeGreaterThan(1)
      for (const k of ['mum-tired', 'brother-tired', 'storm', 'lift-closed'] as const) expect(replan(d, k, real).lines.length).toBeGreaterThan(0)
      for (const l of a.lines) expect(`${l.title} ${l.text}`).not.toMatch(NO_DASH)
    }
  })
  it('every restaurant and activity carries a source and a checked date', () => {
    for (const r of Object.values(real.rests)) { expect(r.src.length).toBeGreaterThan(0); expect(r.checked).toBe('2026-12-18') }
    for (const a of Object.values(real.acts)) { expect(a.src.length).toBeGreaterThan(0); expect(a.checked).toBe('2026-12-18') }
  })
  it('keeps karting out of reach of the add button', () => {
    const k = concierge('karting', real)[0]
    expect(k.add).toBeUndefined()
    expect(k.tone).toBe('warn')
  })
})
