import { useMemo, useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { concierge, CONCIERGE_HINTS, cutList, dayAdvice, REPLAN_ICON, REPLAN_LABEL, replan, type Answer, type ReplanKind } from '../advisor/engine'
import { useCtx } from '../advisor/useCtx'
import { addActToDay, applyReplan, pickRestaurant } from '../lib/actions'
import { toast } from '../lib/bus'
import { focusDate, getDay, saveDay, setBookState, useDays, useNow, useTrip } from '../lib/select'
import { hm, shortDate } from '../lib/time'
import { sortBlocks } from '../lib/timeline'
import { isAdmin } from '../sync/permissions'
import { token, useMe } from '../sync/store'
import { askAi } from '../sync/backend'
import type { Block, Day } from '../sync/types'
import { Comments, DayChips, StatusTag, VoteBar } from '../ui/bits'
import { Chip, Empty, Icon, Note, PageHead, Seg, Sources } from '../ui/kit'
import { ApproveRow, SuggestionsCard } from './DayParts'
import { tr } from '../i18n'

type Tab = 'day' | 'replan' | 'cuts' | 'ask'

export function Advisor() {
  const search = useSearch()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const [, go] = useLocation()
  const days = useDays()
  const now = useNow()
  const [tab, setTab] = useState<Tab>(() => (['day', 'replan', 'cuts', 'ask'].includes(q.get('tab') ?? '') ? (q.get('tab') as Tab) : 'day'))
  const [date, setDate] = useState<string | undefined>(() => q.get('day') ?? undefined)
  const d = date ?? focusDate(days, now.date)
  const day = days.find((x) => x.date === d)
  return (
    <div data-testid="advisor">
      <PageHead title={tr('Advisor')} photo="forest" back={() => go('/')} />
      <div className="mx-4"><Note>{tr('Fixed rules over the research saved on 18 December. It is not a live AI and it cannot check the internet. Open the sources for anything that matters.')}</Note></div>
      <div className="px-4 mt-3"><Seg<Tab> label={tr('Section')} value={tab} onChange={setTab} options={[{ v: 'day', t: tr('Day') }, { v: 'replan', t: tr('Replan') }, { v: 'cuts', t: tr('Money') }, { v: 'ask', t: tr('Ask') }]} /></div>
      {tab !== 'cuts' && <div className="mt-3"><DayChips days={days} value={d} onChange={setDate} today={now.date} /></div>}
      {tab === 'day' && day && <DayCard day={day} />}
      {tab === 'replan' && day && <Replans day={day} />}
      {tab === 'cuts' && <Cuts />}
      {tab === 'ask' && <Ask date={d} />}
    </div>
  )
}

function DayCard({ day }: { day: Day }) {
  const ctx = useCtx()
  const [, go] = useLocation()
  const a = useMemo(() => dayAdvice(day, ctx), [day, ctx])
  return (
    <div className="mt-4" data-testid="advice">
      <div className="px-4">
        <p className="font-semibold text-pine">{a.headline}</p>
        <h2 className="serif text-[1.6rem]">{shortDate(day.date)}</h2>
      </div>
      <ul className="px-4 mt-3 space-y-2.5">
        {a.lines.map((l, i) => (
          <li key={i} className={`card p-4 ${l.tone === 'warn' ? '!bg-warnsoft text-warn' : ''}`} data-testid="advice-line">
            <div className="flex gap-3 items-start">
              <span className={`grid place-items-center w-10 h-10 rounded-2xl shrink-0 ${l.tone === 'warn' ? 'bg-white/50' : 'bg-pinesoft text-pine'}`}><Icon name={l.icon} size={21} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{l.title}</p>
                <p className="mt-0.5">{l.text}</p>
                {l.go && <button type="button" className="press mt-2 min-h-[2.6rem] px-3.5 rounded-full border-2 border-current font-bold inline-flex items-center gap-1.5" onClick={() => go(l.go!)}>{tr('Open')}<Icon name="right" size={17} /></button>}
              </div>
            </div>
            {l.src && <div className={l.tone === 'warn' ? 'text-ink' : ''}><Sources src={l.src.filter((s) => s.u)} /></div>}
          </li>
        ))}
      </ul>
      <div className="mt-5"><ApproveRow day={day} /></div>
      <div className="px-4 mt-5">
        <p className="font-bold mb-2">{tr('Does this day work for you?')}</p>
        <VoteBar target={`plan:${day.date}`} label={tr('Vote on this day')} />
        <div className="mt-3"><Comments target={`plan:${day.date}`} placeholder={tr('Tell Dru what you would change')} /></div>
      </div>
    </div>
  )
}

function diffLines(before: Block[], after: Block[]): string[] {
  const out: string[] = []
  const a = new Map(before.map((b) => [b.id, b]))
  const z = new Map(after.map((b) => [b.id, b]))
  for (const b of sortBlocks(after)) {
    const o = a.get(b.id)
    if (!o) out.push(tr('New at {0}: {1}', { 0: hm(b.start), 1: b.title }))
    else if (o.title !== b.title) out.push(`${hm(b.start)}: ${b.title}`)
    else if (o.start !== b.start) out.push(tr('{0}: {1} moves to {2}', { 0: b.title, 1: hm(o.start), 2: hm(b.start) }))
    else if (o.dur !== b.dur) out.push(tr('{0}: ends at {1} instead of {2}', { 0: b.title, 1: hm(b.start + b.dur), 2: hm(o.start + o.dur) }))
  }
  for (const b of before) if (!z.has(b.id)) out.push(tr('Off the plan: {0}', { 0: b.title }))
  return out
}

function Replans({ day }: { day: Day }) {
  const ctx = useCtx()
  const me = useMe()
  const [, go] = useLocation()
  const [kind, setKind] = useState<ReplanKind | null>(null)
  const admin = isAdmin(me)
  const p = useMemo(() => (kind ? replan(day, kind, ctx) : null), [kind, day, ctx])
  const changes = useMemo(() => (p ? diffLines(day.blocks, p.blocks) : []), [p, day])
  return (
    <div className="mt-4">
      <p className="px-4 font-bold">{tr('Something changed on')} {shortDate(day.date)}?</p>
      <div className="px-4 grid grid-cols-2 gap-2.5 mt-2.5">
        {(Object.keys(REPLAN_LABEL) as ReplanKind[]).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} data-testid={`replan-${k}`} onClick={() => setKind(kind === k ? null : k)}
            className={`press card min-h-[5.4rem] p-3.5 text-left flex flex-col justify-between ${kind === k ? '!bg-pine !text-onpine' : ''}`}>
            <Icon name={REPLAN_ICON[k]} size={26} className={kind === k ? '' : 'text-pine'} />
            <span className="font-bold text-[1.05rem] leading-tight">{REPLAN_LABEL[k]}</span>
          </button>
        ))}
      </div>
      {p && (
        <div className="mx-4 mt-4 card p-4" data-testid="proposal">
          <h2 className="font-bold text-[1.15rem]">{p.title}</h2>
          <ul className="mt-2 space-y-1.5 list-disc pl-5">{p.lines.map((l) => <li key={l}>{l}</li>)}</ul>
          {changes.length > 0 && (
            <>
              <p className="font-bold mt-4">{tr('On the timeline')}</p>
              <ul className="mt-1.5 space-y-1.5" data-testid="proposal-changes">{changes.map((c) => <li key={c} className="flex gap-2 items-start"><Icon name="right" size={17} className="mt-1 shrink-0 text-pine" /><span className="num">{c}</span></li>)}</ul>
            </>
          )}
          {p.cancel.length > 0 && (
            <>
              <p className="font-bold mt-4">{tr('To cancel or move')}</p>
              <ul className="mt-1.5 space-y-2">
                {p.cancel.map((c) => (
                  <li key={c.bookId} className="flex items-center gap-2">
                    <span className="flex-1 min-w-0">{c.title}</span>
                    <button type="button" className="btn btn-line press !min-h-[2.75rem]" onClick={() => { setBookState(c.bookId, { status: 'cancelled', note: tr('Cancelled: {0}', { 0: p.title }) }); toast(tr('Marked as cancelled in the tracker.'), 'ok') }}>{tr('Mark cancelled')}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <Sources src={p.src} />
          <button type="button" className="btn btn-pine press w-full mt-4" disabled={admin && (!p.changed || !!day.locked)} data-testid="proposal-apply"
            onClick={() => { if (applyReplan(day.date, p.kind, ctx)) { setKind(null); if (admin) go(`/days/${day.date}`) } }}>
            {admin ? (p.changed ? tr('Apply to {0}', { 0: shortDate(day.date) }) : tr('Nothing to change')) : tr('Send to Dru for approval')}
          </button>
          {admin && day.locked && <p className="text-warn font-semibold mt-2">{tr('This day is locked. Unlock it on the day page first.')}</p>}
          {admin && p.changed && <p className="text-ink2 text-[0.94rem] mt-2">{tr('You can undo straight after applying.')}</p>}
        </div>
      )}
      <div className="mt-5"><SuggestionsCard title={tr('Waiting for Dru')} /></div>
    </div>
  )
}

function Cuts() {
  const ctx = useCtx()
  const trip = useTrip()
  const me = useMe()
  const admin = isAdmin(me)
  const list = useMemo(() => cutList(ctx), [ctx])
  const landed = trip?.moneyLanded ?? false
  const swapDinner = (date: string) => {
    const day = getDay(date)
    const cheap = day?.cheap?.dinner
    const b = day?.blocks.find((x) => x.type === 'dinner')
    if (!day || !b) return
    if (!cheap || cheap === 'home') {
      const before = day
      saveDay({ ...day, blocks: day.blocks.map((x) => (x.id === b.id ? { ...x, title: tr('Dinner at the chalet'), restId: undefined, travel: undefined, pin: undefined, tags: x.tags?.filter((t) => t !== 'money'), detail: tr('Swap while the money has not landed. Was: {0}.', { 0: b.title }), src: 'advisor' as const } : x)) })
      toast(tr('Dinner on {0} is now at the chalet.', { 0: shortDate(date) }), 'ok', { label: tr('Undo'), run: () => saveDay(before) })
    } else if (ctx.rests[cheap]) pickRestaurant(date, 'dinner', cheap, ctx.rests[cheap], b.id)
  }
  return (
    <div className="mt-4" data-testid="cuts">
      <div className="mx-4">
        {landed
          ? <Note kind="pine"><span className="font-bold">{tr('The money has landed.')}</span> {tr('Nothing needs cutting. This list is here if plans change.')}</Note>
          : <Note kind="warn"><span className="font-bold">{tr('The money has not landed.')}</span> {tr('These depend on it. Book free cancellation only, and cancel in time if it does not arrive.')}</Note>}
      </div>
      {list.length === 0 && <Empty icon="euro" title={tr('Nothing depends on the money')} />}
      <ul className="px-4 mt-3 space-y-2.5">
        {list.map((c) => (
          <li key={c.key} className="card p-4" data-testid="cut-item">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-snug">{c.title}</p>
                <p className="text-ink2 text-[0.95rem] num">{c.date ? shortDate(c.date) : tr('Any day')}{c.est ? tr(', about {0}', { 0: c.est }) : tr(', cost to confirm')}</p>
              </div>
              {c.status && <StatusTag status={c.status} />}
            </div>
            <p className="mt-2"><span className="font-bold">{tr('Instead:')} </span>{c.swap}.</p>
            <div className="flex flex-wrap gap-2 mt-3 empty:hidden">
              {c.bookId && c.status !== 'cancelled' && <button type="button" className="btn btn-line press" onClick={() => { setBookState(c.bookId!, { status: 'cancelled', note: tr('Cancelled: money had not landed') }); toast(tr('Marked as cancelled in the tracker.'), 'ok') }} data-testid="cut-cancel">{tr('Mark cancelled')}</button>}
              {admin && c.bookId?.startsWith('dinner-') && c.date && <button type="button" className="btn btn-soft press" onClick={() => swapDinner(c.date!)} data-testid="cut-swap">{tr('Apply the swap')}</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Ask({ date }: { date?: string }) {
  const ctx = useCtx()
  const me = useMe()
  const [, go] = useLocation()
  const [text, setText] = useState('')
  const [asked, setAsked] = useState('')
  const [ai, setAi] = useState<{ q: string; text?: string; err?: string } | null>(null)
  const askClaude = (q: string) => {
    setAi({ q })
    askAi(token(), q).then((text) => setAi((cur) => (cur?.q === q ? { q, text } : cur))).catch((e: { code?: string }) => setAi((cur) => (cur?.q === q ? { q, err: e.code ?? 'AI_ERROR' } : cur)))
  }
  const answers = useMemo<Answer[]>(() => (asked ? concierge(asked, ctx, date) : []), [asked, ctx, date])
  const admin = isAdmin(me)
  const day = ctx.days.find((d) => d.date === date)
  const add = (a: Answer) => {
    if (!a.add || !date) return
    if (a.add.kind === 'act') { const act = ctx.acts[a.add.id]; if (act) addActToDay(date, a.add.id, act, act.cat === 'apres' ? 15 * 60 + 30 : 15 * 60) }
    else { const r = ctx.rests[a.add.id]; if (r) pickRestaurant(date, r.meals.includes('dinner') && !r.meals.includes('lunch') ? 'dinner' : r.slope ? 'lunch' : r.meals.includes('dinner') ? 'dinner' : 'lunch', a.add.id, r) }
  }
  return (
    <div className="mt-4" data-testid="ask">
      <form className="px-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); setAsked(text.trim()); askClaude(text.trim()) }}>
        <input className="field flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('Ask about food, après, getting around')} enterKeyHint="search" aria-label={tr('Ask the advisor')} data-testid="ask-input" />
        <button type="submit" className="btn btn-pine press !px-4" aria-label={tr('Ask')} disabled={!text.trim()} data-testid="ask-go"><Icon name="send" /></button>
      </form>
      <div className="hscroll noscroll mt-2.5">
        {CONCIERGE_HINTS.map((h) => <Chip key={h} on={asked === h} onClick={() => { setText(h); setAsked(h) }}>{h}</Chip>)}
      </div>
      {ai && ai.err !== 'NOT_CONFIGURED' && (
        <div className="mx-4 mt-3 card p-6" data-testid="ai-answer" aria-live="polite">
          <p className="text-ink2 text-[0.875rem]">Claude</p>
          {!ai.text && !ai.err && <p className="mt-2 text-ink2">{tr('Thinking')}</p>}
          {ai.text && <p className="mt-2 whitespace-pre-line">{ai.text}</p>}
          {ai.err && <p className="mt-2 text-warn">{ai.err === 'SLOW_DOWN' ? tr('Too many questions this hour. Try again later.') : ai.err === 'NETWORK' ? tr('No signal. Try again when you are online.') : tr('Claude could not answer right now.')}</p>}
          {ai.text && <p className="mt-3 text-ink2 text-[0.875rem]">{tr('An AI answer from the saved plan. It cannot book or change anything. Check what matters.')}</p>}
        </div>
      )}
      {asked && answers.length === 0 && !ai?.text && <Empty icon="spark" title={tr('Nothing in the research on that')}>{tr('Try a simpler word: fondue, taxi, terrace, spa, Aston.')}</Empty>}
      <ul className="px-4 mt-3 space-y-2.5">
        {answers.map((a) => (
          <li key={a.key} className={`card p-4 ${a.tone === 'warn' ? '!bg-warnsoft' : ''}`} data-testid="answer">
            <p className="font-bold text-[1.08rem]">{a.title}</p>
            <p className="mt-1">{a.text}</p>
            <div className="flex flex-wrap gap-2 mt-3 empty:hidden">
              {a.add && day && <button type="button" className="btn btn-pine press" onClick={() => add(a)} data-testid="answer-add"><Icon name="plus" size={19} />{admin ? tr('Add to {0}', { 0: shortDate(day.date) }) : tr('Suggest for {0}', { 0: shortDate(day.date) })}</button>}
              {a.go && <button type="button" className="btn btn-soft press" onClick={() => go(a.go!)}>{tr('Open')}<Icon name="right" size={18} /></button>}
            </div>
            <Sources src={a.src?.filter((s) => s.u)} checked={a.checked} />
          </li>
        ))}
      </ul>
    </div>
  )
}
