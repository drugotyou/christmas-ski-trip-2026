import { applyRestaurant, endOf, findConflicts, leaveAt, movement, sortBlocks } from '../lib/timeline'
import { dur, hm, shortDate } from '../lib/time'
import type { Act, Block, Book, BookStatus, Cost, Day, Guide, Rest, Src, Trip } from '../sync/types'
import { tr } from '../i18n'

// The advisor is a set of plain rules over the researched notes saved in the app.
// It is not a live AI and it never looks anything up. Every answer carries the sources it came from.

export interface Ctx {
  trip?: Trip
  days: Day[]
  rests: Record<string, Rest>
  acts: Record<string, Act>
  guides: (Guide & { id: string })[]
  books: { id: string; book: Book; status: BookStatus }[]
  costs: (Cost & { id: string })[]
  /** Person keys the rules talk about: the teenager and the beginner. */
  keys?: { minor: string; mum: string }
}

export const priceText = (r: Pick<Rest, 'priceMin' | 'priceMax' | 'priceNote'>): string => {
  if (r.priceMin != null && r.priceMax != null) return tr('EUR {0} to {1} per person', { 0: r.priceMin, 1: r.priceMax })
  if (r.priceMin != null) return tr('From EUR {0} per person', { 0: r.priceMin })
  if (r.priceMax != null) return tr('Up to EUR {0} per person', { 0: r.priceMax })
  return r.priceNote ?? tr('Price: to confirm')
}
export const dogText = (d?: string) => (d === 'yes' ? tr('Dogs welcome per the listing') : d === 'no' ? tr('No dogs') : tr('Dog at the table: to confirm'))

const open = (s: BookStatus) => s === 'tobook' || s === 'requested'

// ---------- what to wear ----------

export function dressFor(day: Day, ctx: Pick<Ctx, 'rests' | 'days'>): string[] {
  const out: string[] = []
  const add = (id: string) => { if (!out.includes(id)) out.push(id) }
  const b = day.blocks
  const longDrive = b.some((x) => x.type === 'drive' && (x.travel?.min ?? 0) >= 200)
  if (longDrive) add('guide:dress-travel')
  if (b.some((x) => x.type === 'ski' || x.type === 'lesson')) add('guide:dress-ski')
  if (b.some((x) => x.type === 'lunch' && x.restId && ctx.rests[x.restId]?.slope)) add('guide:dress-lunch')
  if (b.some((x) => x.type === 'apres' && !x.tags?.includes('late'))) add('guide:dress-apres-terrace')
  if (b.some((x) => x.type === 'spa' || x.actId === 'act:aquamotion')) add('guide:dress-spa')
  if (b.some((x) => x.actId === 'act:dog-sledding')) add('guide:dress-dogs')
  if (b.some((x) => x.actId === 'act:horse')) add('guide:dress-horse')
  const dinner = b.find((x) => x.type === 'dinner' && x.restId)
  if (day.date.endsWith('-12-24')) add('guide:dress-eve')
  else if (dinner) {
    const r = ctx.rests[dinner.restId!]
    add(r && (r.exclusive || /1850/.test(r.village)) ? 'guide:dress-dinner-1850' : 'guide:dress-dinner-village')
  }
  if (day.date.endsWith('-12-25')) add('guide:dress-day')
  if (b.some((x) => x.type === 'apres' && x.tags?.includes('late'))) add('guide:dress-apres-late')
  return out
}

// ---------- Aston ----------

/** Longest stretch the dog would be alone at the chalet, from the day's own blocks. */
export function astonAlone(day: Day): { from: number; to: number; min: number } | null {
  const blocks = sortBlocks(day.blocks)
  const leave = blocks.find((b) => b.type === 'drive' && b.tags?.includes('leave'))
  if (!leave) return null
  if (blocks.some((b) => b.type === 'drive' && (b.travel?.min ?? 0) >= 200)) return null
  const back = blocks.find((b) => b.start > leave.start && (b.tags?.includes('aston') || (b.type === 'home' && (b.ppl?.length ?? 4) >= 3)))
  const last = blocks[blocks.length - 1]
  const lateBack = blocks.filter((b) => b.type === 'dinner' && b.travel?.back).map((b) => endOf(b) + (b.travel?.back ?? 0))
  const to = back ? back.start : Math.max(last.start, ...lateBack)
  return { from: leave.start, to, min: to - leave.start }
}

// ---------- the daily card ----------

export interface AdviceLine { icon: string; title: string; text: string; tone?: 'warn' | 'pine'; src?: Src[]; go?: string }
export interface Advice { date: string; headline: string; lines: AdviceLine[]; dress: string[]; todo: { id: string; title: string; deadline?: string; status: BookStatus }[] }

export function dayAdvice(day: Day, ctx: Ctx): Advice {
  const blocks = sortBlocks(day.blocks)
  const lines: AdviceLine[] = []
  const leave = blocks.find((b) => b.type === 'drive' && b.tags?.includes('leave'))
  const lesson = blocks.find((b) => b.type === 'lesson')
  const lunch = blocks.find((b) => b.type === 'lunch')
  const apres = blocks.find((b) => b.type === 'apres' && !b.tags?.includes('late'))
  const dinner = blocks.find((b) => b.type === 'dinner')
  const late = blocks.find((b) => b.tags?.includes('late'))
  const money = ctx.trip?.moneyLanded ?? false

  const plan: string[] = []
  if (leave) plan.push(tr('Leave the chalet at {0}', { 0: hm(leave.start) }))
  if (lesson) plan.push(tr('Mum\'s lesson at {0}', { 0: hm(lesson.start) }))
  if (lunch) plan.push(tr('lunch at {0}', { 0: hm(lunch.start) }))
  if (dinner) plan.push(tr('dinner at {0}', { 0: hm(dinner.start) }))
  const steps = plan.join(', ')
  lines.push({ icon: 'route', title: tr('Best plan'), text: `${day.title} ${steps ? steps[0].toUpperCase() + steps.slice(1) + '.' : ''}`.trim(), go: `/days/${day.date}` })

  if (lunch) {
    const r = lunch.restId ? ctx.rests[lunch.restId] : undefined
    const low = day.low?.lunch ? ctx.rests[day.low.lunch] : undefined
    let text = r ? `${r.name}, ${r.village}. ${r.why ?? r.cuisine}. ${dogText(r.dog)}.` : tr('No restaurant chosen yet. Pick one in Eat: somewhere Mum can reach without skis.')
    if (low && low !== r) text += tr(' If the weather closes in: {0}, {1}.', { 0: low.name, 1: low.village })
    lines.push({ icon: 'eat', title: tr('Lunch, {0}', { 0: hm(lunch.start) }), text, src: r?.src, go: lunch.restId ? `/eat?open=${lunch.restId}` : `/eat?pick=${day.date}:${lunch.id}`, tone: r ? undefined : 'warn' })
  }
  if (apres) {
    const a = apres.actId ? ctx.acts[apres.actId] : undefined
    const low = day.low?.apres ? ctx.acts[day.low.apres] : undefined
    let text = a ? `${a.name}, ${a.village}. ${a.what}` : apres.title
    if (a?.lastLift) text += ` ${a.lastLift}`
    if (low && low !== a) text += tr(' Sheltered swap: {0}, {1}.', { 0: low.name, 1: low.village })
    lines.push({ icon: 'glass', title: tr('Après, {0}', { 0: hm(apres.start) }), text, src: a?.src, go: apres.actId ? `/do?open=${apres.actId}` : undefined })
  }
  if (dinner) {
    const r = dinner.restId ? ctx.rests[dinner.restId] : undefined
    const cheap = day.cheap?.dinner
    let text = r ? `${r.name}, ${r.village}. ${priceText(r)}. ${dogText(r.dog)}.` : dinner.title
    if (r && dinner.travel?.min) text += tr(' Leave by {0}.', { 0: hm(leaveAt(dinner)) })
    if (r && !money && cheap) text += cheap === 'home' ? tr(' Money not landed: cancel free and cook at the chalet.') : tr(' Money not landed: swap to {0}.', { 0: ctx.rests[cheap]?.name ?? tr('a cheaper table') })
    lines.push({ icon: 'dinner', title: tr('Dinner, {0}', { 0: hm(dinner.start) }), text, src: r?.src, go: dinner.restId ? `/eat?open=${dinner.restId}` : undefined, tone: r && !money && dinner.tags?.includes('money') ? 'warn' : undefined })
  }

  const mv = movement(blocks)
  if (day.move || mv.legs) {
    const cost = mv.cost > 0 ? tr(' Known road cost: EUR {0}.', { 0: mv.cost.toFixed(2) }) : ''
    lines.push({ icon: 'car', title: tr('Getting around: {0}', { 0: day.move?.mode ?? tr('Drive') }), text: tr('{0} About {1} on the move in {2} {3}.{4}', { 0: day.move?.text ?? '', 1: dur(mv.min), 2: mv.legs, 3: mv.legs === 1 ? tr('leg') : tr('legs'), 4: cost }).trim(), go: '/move' })
  }

  const dress = dressFor(day, ctx)
  const dressTitles = dress.map((id) => ctx.guides.find((g) => g.id === id)?.title).filter(Boolean)
  if (dressTitles.length) lines.push({ icon: 'shirt', title: tr('What to wear'), text: dressTitles.join(', ') + '.', go: `/dress?day=${day.date}` })

  const todo = ctx.books.filter((x) => x.book.date === day.date && open(x.status)).map((x) => ({ id: x.id, title: x.book.title, deadline: x.book.deadline, status: x.status }))
  if (todo.length) lines.push({ icon: 'calcheck', title: tr('{0} to book for this day', { 0: todo.length }), text: todo.map((t) => t.title).join('. ') + '.', tone: 'warn', go: '/book' })

  if (blocks.some((b) => b.tags?.includes('alcohol'))) {
    lines.push({ icon: 'shield', title: tr('Sober driver'), text: tr('Name the driver at breakfast: zero alcohol for them. Brother: terrace, music and hot chocolate, no alcohol. Never ski or drive after drinking.') })
  }
  if (late) lines.push({ icon: 'moon', title: tr('Late option, adults only'), text: tr('{0}. Dru and sister only. Brother and Mum go home first. Book the taxi before you go out.', { 0: late.title }), tone: 'warn' })

  const alone = astonAlone(day)
  if (alone && alone.min >= 8 * 60) {
    lines.push({ icon: 'paw', title: tr('Aston'), text: tr('As planned, Aston would be alone from about {0} to {1}: {2}. The house rule says never all day and all night without a break. Plan a midday visit, or bring him for the village parts.', { 0: hm(alone.from), 1: hm(alone.to), 2: dur(alone.min) }), tone: 'warn' })
  }

  const conflicts = findConflicts(day).filter((c) => c.kind !== 'nolift')
  if (conflicts.length) lines.push({ icon: 'warn', title: tr('{0} timing {1}', { 0: conflicts.length, 1: conflicts.length === 1 ? tr('problem') : tr('problems') }), text: conflicts[0].text, tone: 'warn', go: `/days/${day.date}` })
  if (blocks.some((b) => b.tags?.includes('lift')) && day.lastLift == null) {
    lines.push({ icon: 'gondola', title: tr('Last lift'), text: tr('Not entered for this day. Check the live lift page in the morning and type the time in, so the app can warn you.'), go: `/days/${day.date}` })
  }
  for (const f of day.flags ?? []) lines.push({ icon: 'warn', title: tr('Found in research'), text: f, tone: 'warn' })
  if (day.watch) lines.push({ icon: 'info', title: tr('Watch out'), text: day.watch })

  return { date: day.date, headline: day.kicker, lines, dress, todo }
}

// ---------- money has not landed ----------

export interface CutItem { key: string; date?: string; title: string; est?: string; swap: string; bookId?: string; status?: BookStatus }

export function cutList(ctx: Ctx): CutItem[] {
  const out: CutItem[] = []
  const cost = (slug: string) => ctx.costs.find((c) => c.id === `cost:${slug}`)
  for (const { id, book, status } of ctx.books) {
    if (!book.money || status === 'cancelled') continue
    const day = ctx.days.find((d) => d.date === book.date)
    const c = cost(id)
    const est = c?.amount != null ? `EUR ${c.amount}` : c?.min != null && c?.max != null ? tr('EUR {0} to {1}', { 0: c.min, 1: c.max }) : undefined
    let swap = tr('Skip it')
    if (book.cat === 'dinner') {
      const cheap = day?.cheap?.dinner
      swap = cheap === 'home' || !cheap ? tr('Cook at the chalet') : tr('Swap to {0}', { 0: ctx.rests[cheap]?.name ?? tr('a cheaper table') })
    } else if (book.cat === 'spa') swap = tr('Keep one visit at most, or walk the village')
    else if (book.cat === 'activity') swap = tr('Village sledging or a snow walk instead')
    else if (book.cat === 'taxi') swap = tr('No late night out: everyone drives home together')
    out.push({ key: id, date: book.date, title: book.title, est, swap, bookId: id, status })
  }
  for (const c of ctx.costs) {
    const slug = c.id.slice(5)
    if (!(c.money && c.optional) || out.some((o) => o.key === slug) || ['spa', 'dogs', 'taxis'].includes(slug)) continue
    out.push({ key: slug, title: c.label, est: c.amount != null ? `EUR ${c.amount}` : undefined, swap: tr('Leave it out') })
  }
  return out.sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9'))
}

// ---------- one tap replans ----------

export type ReplanKind = 'mum-tired' | 'brother-tired' | 'storm' | 'lift-closed'
export const REPLAN_LABEL: Record<ReplanKind, string> = { 'mum-tired': tr('Mum is tired'), 'brother-tired': tr('Brother is tired'), storm: tr('Snow storm'), 'lift-closed': tr('Link lift closed') }
export const REPLAN_ICON: Record<ReplanKind, string> = { 'mum-tired': 'lesson', 'brother-tired': 'moon', storm: 'snow', 'lift-closed': 'gondola' }

export interface Proposal { kind: ReplanKind; date: string; title: string; lines: string[]; blocks: Block[]; changed: boolean; cancel: { bookId: string; title: string }[]; src?: Src[] }

const without = (tags: string[] | undefined, ...drop: string[]) => { const t = (tags ?? []).filter((x) => !drop.includes(x)); return t.length ? t : undefined }

export function replan(day: Day, kind: ReplanKind, ctx: Ctx): Proposal {
  let blocks = sortBlocks(day.blocks).map((b) => ({ ...b }))
  const lines: string[] = []
  const cancel: { bookId: string; title: string }[] = []
  const bookFor = (cat: string) => ctx.books.filter((x) => x.book.date === day.date && x.book.cat === cat && x.status !== 'cancelled')
  let src: Src[] | undefined
  const MUM = ctx.keys?.mum ?? 'mum'
  const KID = ctx.keys?.minor ?? 'brother'

  if (kind === 'mum-tired') {
    const lessons = blocks.filter((b) => b.type === 'lesson')
    if (lessons.length) {
      for (const l of lessons) {
        blocks = blocks.map((b) => (b.id === l.id ? { ...b, type: 'home' as const, title: tr('Mum: slow morning, chalet or village with Aston'), detail: tr('Was: {0}. Nobody has to ski every day.', { 0: l.title }), pin: undefined, src: 'advisor' as const } : b))
        lines.push(tr('The {0} lesson comes off today\'s plan.', { 0: hm(l.start) }))
      }
      for (const x of bookFor('lesson')) cancel.push({ bookId: x.id, title: x.book.title })
      lines.push(tr('Call ESF to cancel or move it. Cancellation terms: to confirm on the call.'))
      lines.push(tr('Aston gets company for the middle of the day.'))
    } else {
      const soft = blocks.filter((b) => (b.type === 'apres' || b.type === 'activity') && b.ppl?.includes(MUM) && b.start >= 14 * 60)
      for (const s of soft) blocks = blocks.map((b) => (b.id === s.id ? { ...b, ppl: b.ppl?.filter((p) => p !== MUM), who: tr('Without Mum'), src: b.src } : b))
      lines.push(lessons.length ? '' : tr('No lesson on this day, so nothing to cancel.'))
      if (soft.length) lines.push(tr('Mum skips: {0}. She chooses on the day.', { 0: soft.map((s) => s.title).join(', ') }))
      else lines.push(tr('The plan already has Mum resting. Nothing to change.'))
    }
    lines.push(tr('Dinner stays as planned unless she says otherwise.'))
  }

  if (kind === 'brother-tired') {
    const cut = blocks.filter((b) => b.type === 'apres' && b.ppl?.includes(KID) && !b.tags?.includes('adults'))
    if (cut.length) {
      const a = cut[0]
      blocks = blocks.filter((b) => b.id !== a.id)
      const after = blocks.filter((b) => b.start >= a.start)
      const stop = after.findIndex((b) => b.pin != null || b.type === 'dinner' || b.type === 'sleep')
      const slide = new Set((stop < 0 ? after : after.slice(0, stop)).map((b) => b.id))
      blocks = sortBlocks(blocks.map((b) => (slide.has(b.id) ? { ...b, start: b.start - a.dur } : b)))
      lines.push(tr('Après comes off: {0}.', { 0: a.title }))
      const home = blocks.find((b) => b.start >= a.start && b.type === 'home')
      if (slide.size) lines.push(tr('Everything up to dinner moves {0} earlier{1}.', { 0: dur(a.dur), 1: home ? tr(': home by about {0}', { 0: hm(home.start) }) : '' }))
      lines.push(tr('Dinner time does not change.'))
    } else {
      const ski = [...blocks].reverse().find((b) => b.type === 'ski' && b.ppl?.includes(KID) && b.dur >= 60)
      if (ski) {
        blocks = blocks.map((b) => (b.id === ski.id ? { ...b, dur: b.dur - 45 } : b))
        blocks = sortBlocks([...blocks, { id: `adv-break-${day.date.slice(8)}`, start: ski.start + ski.dur - 45, dur: 45, type: 'activity', title: tr('Break: hot chocolate indoors'), who: tr('Brother, and whoever stays with him'), ppl: [KID], src: 'advisor' }])
        lines.push(tr('The last ski block ends 45 minutes earlier, with a warm break at {0}.', { 0: hm(ski.start + ski.dur - 45) }))
      } else lines.push(tr('No après or long ski block for him today. Nothing to change.'))
    }
    lines.push(tr('An adult stays with him. Late options are adults only anyway.'))
  }

  if (kind === 'storm') {
    src = ctx.trip?.links.weather
    const leave = blocks.find((b) => b.type === 'drive' && b.tags?.includes('leave'))
    if (leave && (leave.travel?.min ?? 0) < 200) {
      const early = new Set(blocks.filter((b) => b.start <= leave.start).map((b) => b.id))
      blocks = blocks.map((b) => (early.has(b.id) ? { ...b, start: b.start - 20 } : b)).map((b) => (b.id === leave.id ? { ...b, dur: b.dur + 20, travel: b.travel ? { ...b.travel, min: b.travel.min + 15 } : b.travel } : b))
      lines.push(tr('Up and out 20 minutes earlier: leave at {0}. Drive slowly, chains where you can reach them.', { 0: hm(leave.start - 20) }))
    }
    const high = blocks.filter((b) => b.type === 'ski' && (b.tags?.includes('high') || b.tags?.includes('far')))
    if (high.length) {
      blocks = blocks.map((b) => (high.some((h) => h.id === b.id) ? { ...b, title: tr('Stay low: Courchevel and La Tania trees'), detail: tr('Was: {0}. In bad wind or heavy snow, ski low and sheltered.', { 0: b.title }), tags: without(b.tags, 'high', 'far'), src: 'advisor' as const } : b))
      lines.push(tr('Skiing stays low, in the trees on the Courchevel and La Tania side. No valley crossing today.'))
    }
    const lunch = blocks.find((b) => b.type === 'lunch')
    const lowLunch = day.low?.lunch
    if (lunch && lowLunch && lunch.restId !== lowLunch && ctx.rests[lowLunch]) {
      const old = lunch.restId ? ctx.rests[lunch.restId]?.name : undefined
      blocks = applyRestaurant(blocks, lunch.id, lowLunch, ctx.rests[lowLunch]).map((b) => (b.id === lunch.id ? { ...b, tags: without(b.tags, 'far', 'high') } : b))
      lines.push(tr('Lunch moves to {0}, {1}.{2} New table: to book.', { 0: ctx.rests[lowLunch].name, 1: ctx.rests[lowLunch].village, 2: old ? tr(' Cancel {0} if it is booked.', { 0: old }) : '' }))
      for (const x of bookFor('lunch')) cancel.push({ bookId: x.id, title: x.book.title })
    }
    const apres = blocks.find((b) => b.type === 'apres' && !b.tags?.includes('late'))
    const lowApres = day.low?.apres
    if (apres && lowApres && apres.actId !== lowApres && ctx.acts[lowApres]) {
      const a = ctx.acts[lowApres]
      blocks = blocks.map((b) => (b.id === apres.id ? { ...b, actId: lowApres, title: tr('Après: {0}, {1}', { 0: a.name, 1: a.village }), detail: tr('Sheltered swap. Was: {0}.', { 0: apres.title }), tags: without(b.tags, 'far', 'high', 'lift'), src: 'advisor' as const } : b))
      lines.push(tr('Après moves to {0}, {1}.', { 0: a.name, 1: a.village }))
    }
    const dinner = blocks.find((b) => b.type === 'dinner' && (b.travel?.min ?? 0) >= 20)
    if (dinner?.travel) {
      blocks = blocks.map((b) => (b.id === dinner.id ? { ...b, travel: { ...b.travel!, min: b.travel!.min + 15, back: b.travel!.back != null ? b.travel!.back + 15 : undefined } } : b))
      lines.push(tr('Allow 15 minutes more each way to dinner: leave by {0}.', { 0: hm(dinner.start - dinner.travel.min - 15) }))
    }
    if (ctx.trip?.weatherTurns) lines.push(ctx.trip.weatherTurns)
    if (!lines.length) lines.push(tr('Nothing in this day needs changing for snow.'))
  }

  if (kind === 'lift-closed') {
    src = ctx.trip?.links.lifts
    const far = blocks.filter((b) => b.type === 'ski' && b.tags?.includes('far'))
    if (far.length) {
      blocks = blocks.map((b) => (far.some((h) => h.id === b.id) ? { ...b, title: tr('Ski the Courchevel side: link lift closed'), detail: tr('Was: {0}.', { 0: b.title }), tags: without(b.tags, 'high', 'far'), src: 'advisor' as const } : b))
      lines.push(tr('Skiers stay on the Courchevel side today.'))
    }
    const lunch = blocks.find((b) => b.type === 'lunch')
    const r = lunch?.restId ? ctx.rests[lunch.restId] : undefined
    const lowLunch = day.low?.lunch
    if (lunch && r && !['courchevel', 'latania', 'bozel'].includes(r.area)) {
      if (lowLunch && ctx.rests[lowLunch]) {
        blocks = applyRestaurant(blocks, lunch.id, lowLunch, ctx.rests[lowLunch]).map((b) => (b.id === lunch.id ? { ...b, tags: without(b.tags, 'far', 'high') } : b))
        lines.push(tr('Lunch moves to {0}, {1}. Cancel {2} if it is booked. New table: to book.', { 0: ctx.rests[lowLunch].name, 1: ctx.rests[lowLunch].village, 2: r.name }))
      } else lines.push(tr('Lunch at {0} is in another valley and may be out of reach. Call them.', { 0: r.name }))
      for (const x of bookFor('lunch')) cancel.push({ bookId: x.id, title: x.book.title })
    }
    const apres = blocks.find((b) => b.type === 'apres' && b.tags?.includes('far'))
    const lowApres = day.low?.apres
    if (apres) {
      if (lowApres && ctx.acts[lowApres]) {
        const a = ctx.acts[lowApres]
        blocks = blocks.map((b) => (b.id === apres.id ? { ...b, actId: lowApres, title: tr('Après: {0}, {1}', { 0: a.name, 1: a.village }), detail: tr('Home valley swap. Was: {0}.', { 0: apres.title }), tags: without(b.tags, 'far', 'high', 'lift'), src: 'advisor' as const } : b))
        lines.push(tr('Après moves to {0}, {1}.', { 0: a.name, 1: a.village }))
      } else lines.push(tr('Après "{0}" needs the link lift. Skip it if the link stays closed.', { 0: apres.title }))
    }
    if (!far.length && !lines.length) lines.push(tr('Nothing in this day needs a link lift.'))
    lines.push(tr('Check the live lift page before you leave, and enter the last lift time for today.'))
  }

  const clean = lines.filter(Boolean)
  const changed = JSON.stringify(sortBlocks(day.blocks)) !== JSON.stringify(blocks)
  return { kind, date: day.date, title: `${REPLAN_LABEL[kind]}: ${shortDate(day.date)}`, lines: clean, blocks, changed, cancel, src }
}

// ---------- concierge: search the researched notes ----------

export interface Answer { key: string; title: string; text: string; src?: Src[]; checked?: string; go?: string; add?: { kind: 'rest' | 'act'; id: string }; tone?: 'warn' }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

function restAnswer(id: string, r: Rest, lead?: string): Answer {
  const bits = [lead, r.why ?? r.cuisine, priceText(r), dogText(r.dog), r.mum === 'yes' ? tr('Mum can reach it without skis') : r.mum === 'no' ? tr('Skiers only') : tr('Access without skis: to confirm'), r.tbc?.length ? tr('To confirm: {0}', { 0: r.tbc.join(', ') }) : ''].filter(Boolean)
  return { key: id, title: `${r.name}, ${r.village}`, text: bits.join('. ') + '.', src: r.src, checked: r.checked, go: `/eat?open=${id}`, add: { kind: 'rest', id } }
}
function actAnswer(id: string, a: Act, lead?: string): Answer {
  const bits = [lead, a.what, a.price ? tr('Price: {0}', { 0: a.price }) : '', a.when ?? '', a.minor === 'no' || a.adultsOnly ? tr('Adults only: not for brother') : '', a.dog === 'no' ? tr('Aston cannot come') : '', a.tbc?.length ? tr('To confirm: {0}', { 0: a.tbc.join(', ') }) : ''].filter(Boolean)
  return { key: id, title: `${a.name}, ${a.village}`, text: bits.join('. ').replace(/\.\./g, '.') + '.', src: a.src, checked: a.checked, go: `/do?open=${id}`, add: a.adultsOnly && a.cat !== 'apres' ? undefined : { kind: 'act', id }, tone: a.adultsOnly ? 'warn' : undefined }
}
function guideAnswer(g: Guide & { id: string }): Answer {
  const text = [g.tip, g.drive, g.park, g.lift, g.bus, g.mum, g.how, g.all, g.say].filter(Boolean).join(' ')
  const go = g.type === 'move' ? '/move' : g.type === 'dress' ? '/dress' : g.type === 'bookhow' ? '/book' : '/eat?seg=brief'
  return { key: g.id, title: g.title, text, src: g.src, checked: g.checked, go }
}

export const CONCIERGE_HINTS = [tr('Fondue tonight'), tr('Where can Aston come?'), tr('Best après for all of us'), tr('Mum without skis'), tr('Cheapest dinner'), tr('Snow storm plan'), tr('Taxi home late'), tr('What do we wear?')]

export function concierge(q: string, ctx: Ctx, date?: string): Answer[] {
  const n = norm(q)
  const has = (...w: string[]) => w.some((x) => n.includes(x))
  const rests = Object.entries(ctx.rests)
  const acts = Object.entries(ctx.acts)
  const ranked = (list: [string, { ranks?: string[] }][], re: RegExp) => list.filter(([, x]) => x.ranks?.some((r) => re.test(norm(r))))
  const out: Answer[] = []
  const push = (a: Answer) => { if (!out.some((o) => o.key === a.key)) out.push(a) }
  const day = ctx.days.find((d) => d.date === date)

  if (has('karting', 'kart')) { const a = ctx.acts['act:karting']; if (a) push({ ...actAnswer('act:karting', a), add: undefined, tone: 'warn' }) }
  if (has('fondue', 'raclette', 'cheese')) {
    for (const [id, r] of ranked(rests as any, /fondue/)) push(restAnswer(id, r as Rest, tr('Our pick for fondue')))
    for (const [id, r] of rests.filter(([, r]) => r.fondue)) push(restAnswer(id, r))
  }
  if (has(tr('christmas eve'), 'eve', '24')) for (const [id, r] of ranked(rests as any, /eve/)) push(restAnswer(id, r as Rest, tr('Our pick for Christmas Eve')))
  if (has(tr('christmas day'), '25 ', tr('christmas dinner')) || n.trim() === '25') for (const [id, r] of ranked(rests as any, /christmas day/)) push(restAnswer(id, r as Rest, tr('Our pick for Christmas Day')))
  if (has('exclusive', 'special', 'luxur', 'fancy', 'michelin', 'treat')) {
    for (const [id, r] of ranked(rests as any, /exclusive/)) push(restAnswer(id, r as Rest, tr('Our pick for a special table')))
    for (const [id, r] of rests.filter(([, r]) => r.exclusive)) push(restAnswer(id, r))
  }
  if (has('cheap', 'value', 'budget', 'money', 'afford')) {
    for (const [id, r] of ranked(rests as any, /value/)) push(restAnswer(id, r as Rest, tr('Best value')))
    for (const [id, r] of rests.filter(([, r]) => r.priceMax != null && r.priceMax <= 45).sort((a, b) => (a[1].priceMax ?? 0) - (b[1].priceMax ?? 0))) push(restAnswer(id, r))
    push({ key: 'cuts', title: tr('If the money has not landed'), text: tr('The Advisor lists every booking that depends on the money, with a cheaper swap for each.'), go: '/advisor?tab=cuts' })
  }
  if (has('terrace', 'sunny', 'sun ', 'view')) {
    for (const [id, r] of ranked(rests as any, /terrace/)) push(restAnswer(id, r as Rest, tr('Best terrace lunch')))
    for (const [id, a] of ranked(acts as any, /sunset/)) push(actAnswer(id, a as Act, tr('Best sunset terrace')))
    for (const [id, r] of rests.filter(([, r]) => r.terrace)) push(restAnswer(id, r))
  }
  if (has('dog', 'aston')) {
    const g = ctx.guides.find((x) => x.id === 'guide:move-aston'); if (g) push(guideAnswer(g))
    for (const [id, r] of rests.filter(([, r]) => r.dog === 'yes')) push(restAnswer(id, r))
    const sled = ctx.acts['act:dog-sledding']; if (has('sled') && sled) push(actAnswer('act:dog-sledding', sled))
  }
  if (has('late', 'night', 'club', 'dance')) for (const [id, a] of acts.filter(([, a]) => a.adultsOnly || /late/.test(norm(a.ranks?.join(' ') ?? '')))) push(actAnswer(id, a, tr('Adults only')))
  if (has('apres', 'party', 'music', 'drink', 'bar')) {
    if (has('family', tr('all of us'), 'everyone', 'mum', 'brother')) for (const [id, a] of ranked(acts as any, /family/)) push(actAnswer(id, a as Act, tr('Best family après')))
    if (has('party')) for (const [id, a] of ranked(acts as any, /party/)) push(actAnswer(id, a as Act, tr('Best party')))
    for (const [id, a] of acts.filter(([, a]) => a.cat === 'apres' && a.ranks?.length)) push(actAnswer(id, a))
    for (const [id, a] of acts.filter(([, a]) => a.cat === 'apres' && a.family)) push(actAnswer(id, a))
  }
  if (has('family', 'kids', 'everyone', tr('all of us'))) {
    for (const [id, r] of ranked(rests as any, /family/)) push(restAnswer(id, r as Rest))
    for (const [id, a] of ranked(acts as any, /family/)) push(actAnswer(id, a as Act))
  }
  if (has('spa', 'pool', 'swim', 'aquamotion', 'sauna')) { const a = ctx.acts['act:aquamotion']; if (a) push(actAnswer('act:aquamotion', a)) }
  if (has('sled', 'husk', 'luge', 'tobog')) for (const [id, a] of acts.filter(([, a]) => a.cat === 'dogsled' || a.cat === 'sledge')) push(actAnswer(id, a))
  if (has('horse', 'riding', 'pony')) for (const [id, a] of acts.filter(([, a]) => a.cat === 'horse')) push(actAnswer(id, a))
  if (has('firework', 'torch', 'santa', tr('world cup'), 'slalom', 'event')) for (const [id, a] of acts.filter(([, a]) => a.cat === 'event')) push(actAnswer(id, a))
  if (has('mum', 'mom', 'beginner', tr('without ski'), tr('non skier'), 'pedestrian')) {
    if (day?.ski?.lesson) push({ key: 'lesson', title: tr('Mum\'s lesson'), text: `${day.ski.lesson} ${day.ski.beginner ?? ''}`.trim(), go: `/days/${day.date}` })
    for (const [id, r] of rests.filter(([, r]) => r.mum === 'yes').slice(0, 5)) push(restAnswer(id, r))
    push({ key: 'replan-mum', title: tr('Mum is tired?'), text: tr('The Advisor can take the lesson off the day in one tap and show what to cancel.'), go: '/advisor?tab=replan' })
  }
  if (has('brother', 'teen', '14', 'minor', tr('under 18'))) {
    for (const [id, a] of acts.filter(([, a]) => a.minor === 'yes' && a.cat !== 'apres').slice(0, 4)) push(actAnswer(id, a))
    push({ key: 'rule-brother', title: tr('House rule'), text: ctx.trip?.rules.find((r) => /Brother/.test(r)) ?? tr('Brother: no alcohol, no nightclubs.') })
  }
  if (has('snow', 'storm', 'weather', 'wind', 'forecast', 'fog')) {
    push({ key: 'weather', title: tr('Weather plan'), text: tr('{0} This app does not show live weather. Open the official pages.', { 0: ctx.trip?.weatherTurns ?? '' }).trim(), src: [...(ctx.trip?.links.weather ?? []), ...(ctx.trip?.links.snow ?? [])], go: '/advisor?tab=replan' })
  }
  if (has('lift', tr('last lift'), 'gondola', 'closed', 'piste')) {
    push({ key: 'lifts', title: tr('Lifts'), text: tr('Lift times change every day. Open the live page, then enter today\'s last lift on the day screen: the app warns you if the plan runs past it.'), src: ctx.trip?.links.lifts, go: date ? `/days/${date}` : '/days' })
  }
  if (has('taxi', 'cab', 'bus', 'shuttle', 'park', 'drive', 'chain', 'road', 'tunnel', 'frejus', 'toll', 'traffic')) {
    const want = has('taxi', 'cab') ? /taxi/ : has('bus', 'shuttle') ? /bus|shuttle/ : has('park') ? /praz|moriond|1850|meribel|tania/ : /road|taxi/
    for (const g of ctx.guides.filter((g) => g.type === 'move' && want.test(norm(g.id + ' ' + g.title)))) push(guideAnswer(g))
  }
  if (has('wear', 'dress', 'clothes', 'outfit', 'shoes')) {
    const ids = day ? dressFor(day, ctx) : []
    for (const g of ctx.guides.filter((g) => g.type === 'dress' && (ids.length ? ids.includes(g.id) : true)).slice(0, 4)) push({ key: g.id, title: tr('Wear: {0}', { 0: g.title }), text: [g.code && g.code !== 'No code' ? tr('Dress code: {0}.', { 0: g.code }) : '', g.all, g.avoid ? tr('Avoid: {0}', { 0: g.avoid }) : ''].filter(Boolean).join(' '), checked: g.checked, go: `/dress${day ? `?day=${day.date}` : ''}` })
  }
  if (has('pack', 'bring', 'luggage', 'suitcase')) push({ key: 'pack', title: tr('Packing lists'), text: tr('One list per person, plus Aston and the car. Tick as you pack.'), go: '/packing' })
  if (has('book', 'reserve', 'reservation', 'table', 'call')) {
    const due = ctx.books.filter((b) => open(b.status)).sort((a, b) => (a.book.deadline ?? '9').localeCompare(b.book.deadline ?? '9')).slice(0, 4)
    if (due.length) push({ key: 'due', title: tr('{0} bookings still open', { 0: ctx.books.filter((b) => open(b.status)).length }), text: due.map((d) => `${d.book.title}${d.book.deadline ? ` (by ${shortDate(d.book.deadline)})` : ''}`).join('. ') + '.', go: '/book', tone: 'warn' })
    const g = ctx.guides.find((x) => x.id === 'guide:bookhow-restaurants'); if (g) push(guideAnswer(g))
  }
  if (has('pass', 'forfait', tr('lift ticket'))) { const g = ctx.guides.find((x) => x.id === 'guide:bookhow-passes'); if (g) push(guideAnswer(g)) }
  if (has('rental', 'rent', 'hire', 'skis', 'boots')) { const g = ctx.guides.find((x) => x.id === 'guide:bookhow-rental'); if (g) push(guideAnswer(g)) }
  if (has('lesson', 'esf', 'instructor')) { const g = ctx.guides.find((x) => x.id === 'guide:bookhow-lessons'); if (g) push(guideAnswer(g)) }

  if (out.length < 3) {
    const words = n.split(/[^a-z0-9]+/).filter((w) => w.length >= 4)
    if (words.length) {
      const score = (text: string) => words.reduce((s, w) => s + (norm(text).includes(w) ? 1 : 0), 0)
      const hits: { s: number; a: Answer }[] = []
      for (const [id, r] of rests) { const s = score(`${r.name} ${r.village} ${r.cuisine} ${r.why ?? ''} ${r.dish ?? ''} ${r.area}`); if (s) hits.push({ s, a: restAnswer(id, r) }) }
      for (const [id, a] of acts) { const s = score(`${a.name} ${a.village} ${a.what} ${a.cat}`); if (s) hits.push({ s, a: actAnswer(id, a) }) }
      for (const g of ctx.guides) { const s = score(`${g.title} ${g.tip ?? ''} ${g.how ?? ''} ${g.all ?? ''}`); if (s) hits.push({ s, a: guideAnswer(g) }) }
      for (const h of hits.sort((a, b) => b.s - a.s).slice(0, 4)) push(h.a)
    }
  }
  return out.slice(0, 8)
}
