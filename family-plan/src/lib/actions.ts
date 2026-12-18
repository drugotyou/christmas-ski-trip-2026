import { replan, type Ctx, type ReplanKind } from '../advisor/engine'
import { isAdmin } from '../sync/permissions'
import { getData, me, put, uid } from '../sync/store'
import type { Act, Block, Book, Day, Rest } from '../sync/types'
import { buzz, toast } from './bus'
import { getDay, saveDay, setBookState } from './select'
import { hm, shortDate } from './time'
import { addBlock, applyRestaurant, fromHome, leaveAt, sortBlocks } from './timeline'
import { tr } from '../i18n'

// Changes to the plan. Dru (admin) changes it directly, with undo.
// Everyone else sends the same change as a suggestion the family can vote on, and Dru approves.

export type SuggType = 'act' | 'rest' | 'replan' | 'lastlift' | 'note'
export interface Sugg {
  by: string
  at: string
  type: SuggType
  date: string
  title: string
  status: 'open' | 'applied' | 'declined'
  blockId?: string
  restId?: string
  actId?: string
  slot?: 'lunch' | 'dinner'
  start?: number
  replan?: ReplanKind
  lastLift?: number
  text?: string
}

export function suggest(s: Omit<Sugg, 'by' | 'at' | 'status'>) {
  put<Sugg>(`sugg:${uid()}`, { ...s, by: me()?.id ?? '', at: new Date().toISOString(), status: 'open' })
  buzz(10)
  toast(tr('Sent to Dru. The family can vote on it.'), 'ok')
}

function saveWithUndo(before: Day, after: Day, text: string) {
  saveDay(after)
  buzz(12)
  toast(text, 'ok', { label: tr('Undo'), run: () => saveDay({ ...before }) })
}

// ---------- activities ----------

export function actBlock(actId: string, act: Act, start: number, day: Day): Block {
  const type = act.blockType ?? (act.cat === 'apres' ? 'apres' : act.cat === 'spa' ? 'spa' : 'activity')
  const prev = [...sortBlocks(day.blocks)].reverse().find((b) => b.start <= start && b.dur > 0)
  const fromHome = !prev || prev.type === 'home' || prev.type === 'sleep'
  const tags = [...(act.adultsOnly ? ['adults'] : []), ...(act.cat === 'apres' ? ['alcohol'] : [])]
  return {
    id: `u-${uid(8)}`, start, dur: act.dur ?? 60, type,
    title: act.cat === 'apres' ? tr('Après: {0}, {1}', { 0: act.name, 1: act.village }) : `${act.name}, ${act.village}`,
    actId, who: act.adultsOnly ? tr('Dru and sister') : tr('Everyone'), ppl: act.adultsOnly ? ['dru', 'sister'] : undefined,
    tags: tags.length ? tags : undefined,
    travel: fromHome && act.driveMin ? { min: act.driveMin, back: act.driveMin, mode: 'drive', from: tr('Bozel'), to: act.village } : undefined,
    src: 'user',
  }
}

/** Warnings shown before an activity goes on the plan. They come from the researched facts, never invented. */
export function actWarnings(act: Act, day?: Day): string[] {
  const out = [...(act.warn ?? [])]
  const has = (re: RegExp) => out.some((w) => re.test(w))
  if (act.adultsOnly && !has(/18|adult/i)) out.push(tr('Adults only: not for brother'))
  if (act.dog === 'no' && !has(/Aston/)) out.push(tr('Aston cannot come: walk him before and after'))
  if (act.cat === 'apres' && !has(/alcohol/i)) out.push(tr('Brother: terrace, hot chocolate and food only. No alcohol'))
  if (act.cat === 'apres' && act.lastLift && day && day.lastLift == null) out.push(tr('Last lift is not entered for this day: check it before you settle in'))
  return out
}

export function addActToDay(date: string, actId: string, act: Act, start: number, replaceBlockId?: string) {
  const day = getDay(date)
  if (!day) return
  if (!isAdmin(me())) { suggest({ type: 'act', date, actId, start, blockId: replaceBlockId, title: tr('{0} on {1} at {2}', { 0: act.name, 1: shortDate(date), 2: hm(start) }) }); return }
  if (day.locked) { toast(tr('This day is locked. Unlock it first.'), 'warn'); return }
  const fresh = actBlock(actId, act, start, day)
  const blocks = replaceBlockId
    ? day.blocks.map((b) => (b.id === replaceBlockId ? { ...b, actId, title: fresh.title, type: fresh.type, tags: fresh.tags, src: 'user' as const } : b))
    : addBlock(day.blocks, fresh, false)
  saveWithUndo(day, { ...day, blocks }, tr('{0} is on {1} at {2}.', { 0: act.name, 1: shortDate(date), 2: hm(start) }))
}

// ---------- restaurants ----------

export function mealBlock(day: Day, slot: 'lunch' | 'dinner'): Block | undefined {
  return day.blocks.find((b) => b.slot === slot) ?? day.blocks.find((b) => b.type === slot)
}

export function pickRestaurant(date: string, slot: 'lunch' | 'dinner', restId: string, rest: Rest, blockId?: string) {
  const day = getDay(date)
  if (!day) return
  if (!isAdmin(me())) { suggest({ type: 'rest', date, restId, slot, blockId, title: tr('{0} for {1} on {2}', { 0: rest.name, 1: slot, 2: shortDate(date) }) }); return }
  if (day.locked) { toast(tr('This day is locked. Unlock it first.'), 'warn'); return }
  const target = (blockId ? day.blocks.find((b) => b.id === blockId) : undefined) ?? mealBlock(day, slot)
  let blocks: Block[]
  let id: string
  if (target) {
    id = target.id
    const prepared = day.blocks.map((b) => (b.id === id ? { ...b, slot, type: slot, travel: b.travel ?? (slot === 'dinner' ? { min: 0, mode: 'drive' as const, from: tr('Bozel') } : undefined) } : b))
    blocks = applyRestaurant(prepared, id, restId, rest)
  } else {
    id = `u-${uid(8)}`
    const fresh: Block = { id, start: slot === 'lunch' ? 13 * 60 : 19 * 60 + 30, dur: slot === 'lunch' ? 90 : 120, type: slot, slot, title: '', who: tr('Everyone'), src: 'user', travel: slot === 'dinner' ? { min: 0, mode: 'drive', from: tr('Bozel') } : undefined }
    blocks = applyRestaurant(addBlock(day.blocks, fresh, false), id, restId, rest)
  }
  const nb = blocks.find((b) => b.id === id)!
  const tail = (nb.travel?.min ? tr(' Leave by {0}.', { 0: hm(leaveAt(nb)) }) : '') + (nb.travel && !fromHome(nb) ? tr(' Check the drive there from {0}.', { 0: nb.travel.from }) : '')
  saveWithUndo(day, { ...day, blocks }, tr('{0} on {1} is now {2}.{3}', { 0: slot === 'lunch' ? tr('Lunch') : tr('Dinner'), 1: shortDate(date), 2: rest.name, 3: tail }))
  syncBookingTask(date, slot, restId, rest, nb.start)
}

/** Keeps the booking tracker pointing at the restaurant that is actually on the plan. */
function syncBookingTask(date: string, slot: 'lunch' | 'dinner', restId: string, rest: Rest, start: number) {
  const slug = `${slot}-${date.slice(8)}`
  const cur = getData<Book>(`book:${slug}`)
  if (cur?.restId === restId) return
  const title = `${slot === 'lunch' ? tr('Lunch') : tr('Dinner')} ${shortDate(date).replace(/ Dec$/, '')}: ${rest.name}`
  const base: Book = cur ?? { title, cat: slot, date, party: 4, who: 'dru', friend: true, status: 'tobook', money: slot === 'dinner', ask: [tr('Is our dog welcome at the table?'), tr('Free cancellation until when?'), tr('Any deposit or card guarantee?')] }
  put<Book>(`book:${slug}`, { ...base, title, restId, time: hm(start), phone: rest.phone, email: rest.email, url: rest.bookUrl ?? rest.web, how: rest.bookHow ?? base.how, src: rest.src })
  setBookState(slug, { status: 'tobook', note: cur?.restId ? tr('Restaurant changed from {0}. Cancel the old table if it was booked.', { 0: getData<Rest>(cur.restId)?.name ?? tr('the earlier choice') }) : undefined })
}

// ---------- last lift, lock, approval ----------

export function setLastLift(date: string, min: number | null) {
  const day = getDay(date)
  if (!day) return
  if (!isAdmin(me())) { if (min != null) suggest({ type: 'lastlift', date, lastLift: min, title: tr('Last lift {0} on {1}', { 0: hm(min), 1: shortDate(date) }) }); return }
  saveDay({ ...day, lastLift: min })
  toast(min == null ? tr('Last lift cleared.') : tr('Last lift set to {0}. The plan is checked against it.', { 0: hm(min) }), 'ok')
}

export function applyReplan(date: string, kind: ReplanKind, ctx: Ctx): boolean {
  const day = getDay(date)
  if (!day) return false
  const p = replan(day, kind, ctx)
  if (!isAdmin(me())) { suggest({ type: 'replan', date, replan: kind, title: p.title, text: p.lines.join(' ') }); return true }
  if (day.locked) { toast(tr('This day is locked. Unlock it first.'), 'warn'); return false }
  if (!p.changed) { toast(tr('Nothing to change on this day.'), 'info'); return false }
  saveWithUndo(day, { ...day, blocks: p.blocks }, tr('{0}: plan updated.', { 0: p.title }))
  return true
}

/** Dru approves a suggestion: the change is applied to the live plan. */
export function applySuggestion(id: string, s: Sugg, ctx: Ctx) {
  if (!isAdmin(me())) return
  if (s.type === 'act' && s.actId && ctx.acts[s.actId]) addActToDay(s.date, s.actId, ctx.acts[s.actId], s.start ?? 15 * 60, s.blockId)
  else if (s.type === 'rest' && s.restId && ctx.rests[s.restId]) pickRestaurant(s.date, s.slot ?? 'dinner', s.restId, ctx.rests[s.restId], s.blockId)
  else if (s.type === 'replan' && s.replan) { if (!applyReplan(s.date, s.replan, ctx)) return }
  else if (s.type === 'lastlift' && s.lastLift != null) setLastLift(s.date, s.lastLift)
  put<Sugg>(id, { ...s, status: 'applied' })
}
export function declineSuggestion(id: string, s: Sugg) { put<Sugg>(id, { ...s, status: 'declined' }) }
