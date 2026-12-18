import { describe, expect, it } from 'vitest'
import { addBlock, applyRestaurant, duplicateBlock, endOf, findConflicts, leaveAt, movement, moveBlock, removeBlock, reorderBlock, setDuration, sharePeople, sortBlocks, MAX_START, MIN_START } from '../../src/lib/timeline'
import type { Block } from '../../src/sync/types'
import { demoSeed, DEMO_DAY_1 } from '../fixtures/demo-seed'

const T = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + m }
const blk = (id: string, time: string, dur: number, o: Partial<Block> = {}): Block => ({ id, start: T(time), dur, type: 'home', title: id, ...o })
const at = (blocks: Block[], id: string) => blocks.find((b) => b.id === id)!
const day1 = () => (demoSeed().find((d) => d.id === `day:${DEMO_DAY_1}`)!.data.blocks as Block[]).map((b) => ({ ...b }))

describe('moving a block', () => {
  const base = [blk('a', '08:00', 30), blk('b', '08:45', 30), blk('c', '10:00', 60, { travel: { min: 20 } }), blk('d', '12:00', 60)]

  it('slides everything after it by the same amount, keeping gaps and travel', () => {
    const out = moveBlock(base, 'b', T('09:05'))
    expect(at(out, 'a').start).toBe(T('08:00'))
    expect(at(out, 'b').start).toBe(T('09:05'))
    expect(at(out, 'c').start).toBe(T('10:20'))
    expect(at(out, 'd').start).toBe(T('12:20'))
    expect(at(out, 'c').start - endOf(at(out, 'b'))).toBe(at(base, 'c').start - endOf(at(base, 'b')))
    expect(leaveAt(at(out, 'c'))).toBe(T('10:00'))
  })
  it('moves earlier too, and never touches blocks before it', () => {
    const out = moveBlock(base, 'c', T('09:30'))
    expect(at(out, 'b').start).toBe(T('08:45'))
    expect(at(out, 'd').start).toBe(T('11:30'))
  })
  it('moves only that block when the slide is off', () => {
    const out = moveBlock(base, 'b', T('09:15'), false)
    expect(at(out, 'c').start).toBe(T('10:00'))
    expect(at(out, 'b').start).toBe(T('09:15'))
  })
  it('snaps to five minutes', () => {
    expect(at(moveBlock(base, 'b', T('08:52')), 'b').start).toBe(T('08:50'))
  })
  it('stops at the edges of the day instead of pushing blocks off it', () => {
    const late = moveBlock(base, 'a', T('23:00') + 600)
    expect(Math.max(...late.map((b) => b.start))).toBeLessThanOrEqual(MAX_START)
    const early = moveBlock(base, 'a', 0)
    expect(Math.min(...early.map((b) => b.start))).toBeGreaterThanOrEqual(MIN_START)
    expect(at(early, 'b').start - at(early, 'a').start).toBe(45)
  })
  it('returns the same list when nothing changes', () => {
    expect(moveBlock(base, 'b', T('08:45'))).toBe(base)
    expect(moveBlock(base, 'nope', 600)).toBe(base)
  })
})

describe('changing a length', () => {
  const base = [blk('a', '08:00', 60), blk('b', '09:00', 30), blk('c', '09:45', 30)]
  it('pushes later blocks when it grows', () => {
    const out = setDuration(base, 'a', 90)
    expect(at(out, 'a').dur).toBe(90)
    expect(at(out, 'b').start).toBe(T('09:30'))
    expect(at(out, 'c').start).toBe(T('10:15'))
  })
  it('pulls later blocks back when it shrinks', () => {
    const out = setDuration(base, 'a', 45)
    expect(at(out, 'b').start).toBe(T('08:45'))
  })
  it('leaves the rest alone when the slide is off, and never goes below zero', () => {
    expect(at(setDuration(base, 'a', 90, false), 'b').start).toBe(T('09:00'))
    expect(at(setDuration(base, 'a', -30), 'a').dur).toBe(0)
  })
})

describe('add, remove, duplicate, reorder', () => {
  const base = [blk('a', '08:00', 30), blk('b', '09:00', 60), blk('c', '10:30', 30)]
  it('adds without moving anything by default', () => {
    const out = addBlock(base, blk('n', '09:15', 30))
    expect(out.map((b) => b.id)).toEqual(['a', 'b', 'n', 'c'])
    expect(at(out, 'c').start).toBe(T('10:30'))
  })
  it('makes room when asked, travel included', () => {
    const out = addBlock(base, blk('n', '09:00', 30, { travel: { min: 15 } }), true)
    expect(at(out, 'b').start).toBe(T('09:45'))
    expect(at(out, 'c').start).toBe(T('11:15'))
    expect(at(out, 'a').start).toBe(T('08:00'))
  })
  it('removes and can close the hole', () => {
    expect(removeBlock(base, 'b').map((b) => b.id)).toEqual(['a', 'c'])
    expect(at(removeBlock(base, 'b', true), 'c').start).toBe(T('09:30'))
  })
  it('duplicates right after the original and makes room', () => {
    const out = duplicateBlock(base, 'b', 'b2')
    expect(at(out, 'b2').start).toBe(T('10:00'))
    expect(at(out, 'c').start).toBe(T('11:30'))
    expect(at(out, 'b2').pin).toBeUndefined()
  })
  it('reorders by re-dealing start times across the stretch', () => {
    const out = reorderBlock(base, 'c', 0)
    expect(out.map((b) => b.id)).toEqual(['c', 'a', 'b'])
    expect(out[0].start).toBe(T('08:00'))
    expect(out.every((b, i) => i === 0 || b.start >= endOf(out[i - 1]))).toBe(true)
    expect(out.reduce((s, b) => s + b.dur, 0)).toBe(120)
  })
})

describe('conflicts', () => {
  it('the demo day starts clean apart from the missing last lift', () => {
    const c = findConflicts({ blocks: day1(), lastLift: null })
    expect(c.map((x) => x.kind)).toEqual(['nolift'])
  })
  it('warns when a pinned lesson or table drifts, and the fix puts it back', () => {
    const moved = moveBlock(day1(), 'a-bfast', T('08:30'))
    const c = findConflicts({ blocks: moved, lastLift: null }).filter((x) => x.kind === 'pin')
    expect(c.map((x) => x.blockId).sort()).toEqual(['a-dinner', 'a-lesson', 'a-lunch'])
    expect(c[0].text).toMatch(/is set for/)
    let fixed = moved
    for (const x of c) fixed = x.fix!(fixed)
    expect(findConflicts({ blocks: fixed, lastLift: null }).filter((x) => x.kind === 'pin')).toHaveLength(0)
  })
  it('people in different lanes do not clash: Mum lesson runs beside the skiers', () => {
    const blocks = day1()
    expect(sharePeople(at(blocks, 'a-lesson'), at(blocks, 'a-ski'))).toBe(false)
    expect(sharePeople(at(blocks, 'a-lesson'), at(blocks, 'a-apres'))).toBe(true)
  })
  it('flags an overlap and offers to trim the earlier block', () => {
    const blocks = setDuration(day1(), 'a-ski2', 90, false)
    const c = findConflicts({ blocks, lastLift: null }).find((x) => x.kind === 'overlap')!
    expect(c.blockId).toBe('a-apres')
    const fixed = c.fix!(blocks)
    expect(findConflicts({ blocks: fixed, lastLift: null }).some((x) => x.kind === 'overlap')).toBe(false)
  })
  it('flags a block that leaves no time to travel', () => {
    const blocks = day1().map((b) => (b.id === 'a-dinner' ? { ...b, travel: { ...b.travel!, min: 100 } } : b))
    const c = findConflicts({ blocks, lastLift: null }).find((x) => x.kind === 'travel')!
    expect(c.blockId).toBe('a-dinner')
    expect(c.text).toMatch(/leave by 17:50/)
  })
  it('checks the plan against the last lift the family typed in', () => {
    const c = findConflicts({ blocks: day1(), lastLift: T('16:00') })
    const ll = c.filter((x) => x.kind === 'lastlift')
    expect(ll.map((x) => x.blockId)).toEqual(['a-apres'])
    const fixed = ll[0].fix!(day1())
    expect(endOf(at(fixed, 'a-apres'))).toBe(T('16:00'))
    expect(findConflicts({ blocks: day1(), lastLift: T('17:00') }).some((x) => x.kind === 'lastlift' || x.kind === 'nolift')).toBe(false)
  })
})

describe('restaurants and movement', () => {
  it('changing the dinner restaurant updates the drive and the leave time, not the table time', () => {
    const blocks = applyRestaurant(day1(), 'a-dinner', 'rest:lodge', { name: 'The Old Lodge', village: 'Pineville', driveMin: 35 })
    const d = at(blocks, 'a-dinner')
    expect(d.title).toBe('Dinner: The Old Lodge, Pineville')
    expect(d.restId).toBe('rest:lodge')
    expect(d.travel).toMatchObject({ min: 35, back: 35 })
    expect(d.start).toBe(T('19:30'))
    expect(leaveAt(d)).toBe(T('18:55'))
  })
  it('a slope lunch has no drive', () => {
    const blocks = applyRestaurant(day1(), 'a-lunch', 'rest:summit', { name: 'Summit Hut', village: 'Pineville', driveMin: undefined })
    expect(at(blocks, 'a-lunch').travel).toBeUndefined()
    expect(at(blocks, 'a-lunch').title).toBe('Lunch: Summit Hut, Pineville')
  })
  it('adds up time on the move for the day, both directions', () => {
    const m = movement(day1())
    expect(m.min).toBe(20 + 20 + 10 + 10)
    expect(m.legs).toBe(4)
    const longer = movement(applyRestaurant(day1(), 'a-dinner', 'rest:lodge', { name: 'x', village: 'y', driveMin: 35 }))
    expect(longer.min).toBe(20 + 20 + 35 + 35)
  })
  it('sorts by start and keeps the original order for ties', () => {
    expect(sortBlocks([blk('x', '09:00', 0), blk('y', '08:00', 0), blk('z', '09:00', 0)]).map((b) => b.id)).toEqual(['y', 'x', 'z'])
  })
})
