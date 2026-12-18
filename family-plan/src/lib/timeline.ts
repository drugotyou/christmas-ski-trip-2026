import type { Block, Day, Rest } from '../sync/types'
import { dur as fmtDur, hm } from './time'
import { tr } from '../i18n'

// Pure timeline rules. No interface code here, so every rule is unit tested.

export const MIN_START = 4 * 60
export const MAX_START = 27 * 60
export const STEP = 5

export const endOf = (b: Block) => b.start + b.dur
export const travelMin = (b: Block) => (b.type === 'drive' ? 0 : b.travel?.min ?? 0)
/** When you have to set off to be on time. */
export const leaveAt = (b: Block) => b.start - travelMin(b)
export const snap = (min: number, step = STEP) => Math.round(min / step) * step

export function sortBlocks(blocks: Block[]): Block[] {
  return blocks.map((b, i) => ({ b, i })).sort((x, y) => x.b.start - y.b.start || x.i - y.i).map((x) => x.b)
}

function clampDelta(blocks: Block[], moving: Block[], delta: number): number {
  if (!moving.length) return 0
  const first = Math.min(...moving.map((b) => b.start))
  const last = Math.max(...moving.map((b) => b.start))
  return Math.max(MIN_START - first, Math.min(MAX_START - last, delta))
}

/**
 * Move one block to a new start time. With cascade on, every block that started at or after it
 * slides by the same amount, so gaps, travel time and buffers after it are preserved.
 */
export function moveBlock(blocks: Block[], id: string, newStart: number, cascade = true): Block[] {
  const b = blocks.find((x) => x.id === id)
  if (!b) return blocks
  const moving = cascade ? blocks.filter((x) => x.id === id || x.start >= b.start) : [b]
  const delta = clampDelta(blocks, moving, snap(newStart) - b.start)
  if (!delta) return blocks
  const ids = new Set(moving.map((x) => x.id))
  return sortBlocks(blocks.map((x) => (ids.has(x.id) ? { ...x, start: x.start + delta } : x)))
}

/** Change how long a block lasts. With cascade on, blocks that started at or after its old end slide. */
export function setDuration(blocks: Block[], id: string, newDur: number, cascade = true): Block[] {
  const b = blocks.find((x) => x.id === id)
  if (!b) return blocks
  const d = Math.max(0, Math.min(16 * 60, snap(newDur)))
  if (d === b.dur) return blocks
  const oldEnd = endOf(b)
  const moving = cascade ? blocks.filter((x) => x.id !== id && x.start >= oldEnd) : []
  const delta = clampDelta(blocks, moving, d - b.dur)
  const ids = new Set(moving.map((x) => x.id))
  return sortBlocks(blocks.map((x) => (x.id === id ? { ...x, dur: d } : ids.has(x.id) ? { ...x, start: x.start + delta } : x)))
}

/** Insert a block. With push on, blocks starting at or after it slide to make room (travel included). */
export function addBlock(blocks: Block[], block: Block, push = false): Block[] {
  if (!push) return sortBlocks([...blocks, block])
  const room = block.dur + travelMin(block)
  const moving = blocks.filter((x) => x.start >= leaveAt(block))
  const delta = clampDelta(blocks, moving, room)
  const ids = new Set(moving.map((x) => x.id))
  return sortBlocks([...blocks.map((x) => (ids.has(x.id) ? { ...x, start: x.start + delta } : x)), block])
}

/** Remove a block. With close on, later blocks slide back to fill the hole. */
export function removeBlock(blocks: Block[], id: string, close = false): Block[] {
  const b = blocks.find((x) => x.id === id)
  if (!b) return blocks
  const rest = blocks.filter((x) => x.id !== id)
  if (!close || !b.dur) return rest
  const moving = rest.filter((x) => x.start >= endOf(b))
  const delta = clampDelta(rest, moving, -b.dur)
  const ids = new Set(moving.map((x) => x.id))
  return sortBlocks(rest.map((x) => (ids.has(x.id) ? { ...x, start: x.start + delta } : x)))
}

export function duplicateBlock(blocks: Block[], id: string, newId: string): Block[] {
  const b = blocks.find((x) => x.id === id)
  if (!b) return blocks
  const copy: Block = { ...b, id: newId, start: endOf(b), pin: undefined, src: 'user', title: b.title }
  return addBlock(blocks, copy, true)
}

/**
 * Reorder: put block `id` at position `to` in the day. Start times are re-dealt across the affected
 * stretch, keeping every block's length and the gap that used to sit at each position.
 */
export function reorderBlock(blocks: Block[], id: string, to: number): Block[] {
  const list = sortBlocks(blocks)
  const from = list.findIndex((b) => b.id === id)
  if (from < 0) return blocks
  const target = Math.max(0, Math.min(list.length - 1, to))
  if (target === from) return blocks
  const lo = Math.min(from, target)
  const hi = Math.max(from, target)
  const gaps: number[] = []
  for (let i = lo; i < hi; i++) gaps.push(Math.max(0, list[i + 1].start - endOf(list[i])))
  const seg = list.slice(lo, hi + 1)
  const moved = seg.splice(from - lo, 1)[0]
  seg.splice(target - lo, 0, moved)
  let t = list[lo].start
  const retimed = seg.map((b, i) => { const nb = { ...b, start: t }; t = t + b.dur + (gaps[i] ?? 0); return nb })
  return sortBlocks([...list.slice(0, lo), ...retimed, ...list.slice(hi + 1)])
}

const EVERYONE = '*'
const people = (b: Block) => (b.ppl?.length ? b.ppl : [EVERYONE])
export function sharePeople(a: Block, b: Block): boolean {
  const pa = people(a), pb = people(b)
  if (pa.includes(EVERYONE) || pb.includes(EVERYONE)) return true
  return pa.some((p) => pb.includes(p))
}

export type ConflictKind = 'pin' | 'overlap' | 'travel' | 'lastlift' | 'nolift'
export interface Conflict {
  key: string
  blockId: string
  kind: ConflictKind
  level: 'warn' | 'info'
  text: string
  fixLabel?: string
  fix?: (blocks: Block[]) => Block[]
}

const NAMES: Record<string, string> = { lesson: tr('Lesson'), lunch: tr('Lunch'), dinner: tr('Dinner'), apres: tr('Après'), spa: tr('Spa'), activity: tr('Activity') }

/** Everything that no longer adds up in a day, each with a one tap fix where one exists. */
export function findConflicts(day: Pick<Day, 'blocks' | 'lastLift'>): Conflict[] {
  const blocks = sortBlocks(day.blocks)
  const out: Conflict[] = []
  for (const b of blocks) {
    if (b.pin != null && b.start !== b.pin) {
      const pin = b.pin
      out.push({
        key: `pin:${b.id}`, blockId: b.id, kind: 'pin', level: 'warn',
        text: tr('{0} is set for {1}. The plan now says {2}.', { 0: NAMES[b.type] ?? tr('This'), 1: hm(pin), 2: hm(b.start) }),
        fixLabel: tr('Keep {0}', { 0: hm(pin) }),
        fix: (bl) => moveBlock(bl, b.id, pin, true),
      })
    }
  }
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i]
    let prev: Block | undefined
    for (let j = i - 1; j >= 0; j--) if (sharePeople(blocks[j], b) && blocks[j].dur > 0) { prev = blocks[j]; break }
    if (!prev) continue
    const a = prev
    const over = endOf(a) - b.start
    const late = endOf(a) - leaveAt(b)
    if (over > 0) {
      const canTrim = a.dur - late >= STEP
      out.push({
        key: `overlap:${a.id}:${b.id}`, blockId: b.id, kind: 'overlap', level: 'warn',
        text: tr('"{0}" runs {1} into "{2}".', { 0: a.title, 1: fmtDur(over), 2: b.title }),
        fixLabel: canTrim ? tr('End "{0}" at {1}', { 0: short(a.title), 1: hm(leaveAt(b)) }) : tr('Move "{0}" to {1}', { 0: short(b.title), 1: hm(endOf(a) + travelMin(b)) }),
        fix: canTrim ? (bl) => setDuration(bl, a.id, a.dur - late, false) : (bl) => moveBlock(bl, b.id, endOf(a) + travelMin(b), true),
      })
    } else if (late > 0) {
      const canTrim = a.dur - late >= STEP
      out.push({
        key: `travel:${a.id}:${b.id}`, blockId: b.id, kind: 'travel', level: 'warn',
        text: tr('Not enough time to get to "{0}": {1} on the road, so leave by {2}.', { 0: short(b.title), 1: fmtDur(travelMin(b)), 2: hm(leaveAt(b)) }),
        fixLabel: canTrim ? tr('End "{0}" at {1}', { 0: short(a.title), 1: hm(leaveAt(b)) }) : tr('Move "{0}" to {1}', { 0: short(b.title), 1: hm(endOf(a) + travelMin(b)) }),
        fix: canTrim ? (bl) => setDuration(bl, a.id, a.dur - late, false) : (bl) => moveBlock(bl, b.id, endOf(a) + travelMin(b), true),
      })
    }
  }
  const lifty = blocks.filter((b) => b.tags?.includes('lift'))
  if (lifty.length) {
    if (day.lastLift == null) {
      out.push({ key: 'nolift', blockId: lifty[lifty.length - 1].id, kind: 'nolift', level: 'info', text: tr('Last lift time is not set for today. Check the lift status this morning and enter it.') })
    } else {
      const ll = day.lastLift
      for (const b of lifty) {
        if (endOf(b) > ll) {
          const startsAfter = b.start >= ll
          out.push({
            key: `lastlift:${b.id}`, blockId: b.id, kind: 'lastlift', level: 'warn',
            text: tr('"{0}" ends at {1}, after the last lift at {2}.', { 0: short(b.title), 1: hm(endOf(b)), 2: hm(ll) }),
            fixLabel: startsAfter ? undefined : tr('End at {0}', { 0: hm(ll) }),
            fix: startsAfter ? undefined : (bl) => setDuration(bl, b.id, ll - b.start, false),
          })
        }
      }
    }
  }
  return out
}

export const short = (s: string, n = 28) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

const HOME = /^(bozel|home|chalet|the chalet)$/i
/** True when a leg starts at the chalet, so the drive time from Bozel applies. */
export const fromHome = (b: Block) => !b.travel?.from || HOME.test(b.travel.from)

/**
 * Point a meal block at a restaurant. The table time stays put and travel follows the restaurant:
 * the drive from Bozel when the leg starts at the chalet, and always the drive home afterwards.
 * When the leg starts somewhere else the drive there is not known, so the earlier figure is kept.
 */
export function applyRestaurant(blocks: Block[], blockId: string, restId: string, rest: Pick<Rest, 'name' | 'village' | 'driveMin'>): Block[] {
  return blocks.map((b) => {
    if (b.id !== blockId) return b
    const prefix = b.slot === 'dinner' || b.type === 'dinner' ? tr('Dinner') : tr('Lunch')
    const next: Block = { ...b, restId, title: `${prefix}: ${rest.name}, ${rest.village}` }
    if ((b.type === 'dinner' || b.travel) && rest.driveMin != null) {
      next.travel = { ...(b.travel ?? {}), min: fromHome(b) ? rest.driveMin : b.travel!.min, back: rest.driveMin, mode: b.travel?.mode ?? 'drive', to: rest.village }
    }
    return next
  })
}

export interface Movement { min: number; legs: number; cost: number; costKnown: boolean }
/** Total time on the move for a day, both directions, and the cost where a figure is known. */
export function movement(blocks: Block[]): Movement {
  let min = 0, legs = 0, cost = 0, costKnown = true
  for (const b of blocks) {
    if (b.type === 'drive') { min += b.travel?.min ?? b.dur; legs++; if (b.travel?.cost != null) cost += b.travel.cost; else costKnown = false }
    else if (b.travel) {
      min += b.travel.min + (b.travel.back ?? 0)
      legs += b.travel.back ? 2 : 1
      if (b.travel.cost != null) cost += b.travel.cost
    }
  }
  return { min, legs, cost, costKnown }
}

export function currentBlock(blocks: Block[], nowMin: number): Block | undefined {
  const list = sortBlocks(blocks)
  let cur: Block | undefined
  for (const b of list) if (b.start <= nowMin) cur = b
  return cur
}
export function nextBlock(blocks: Block[], nowMin: number): Block | undefined {
  return sortBlocks(blocks).find((b) => b.start > nowMin)
}
