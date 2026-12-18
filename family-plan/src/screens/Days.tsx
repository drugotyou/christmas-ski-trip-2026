import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { suggest } from '../lib/actions'
import { toast } from '../lib/bus'
import { focusDate, saveDay, useDays, useNow, useTrip } from '../lib/select'
import { shortDate } from '../lib/time'
import { isAdmin } from '../sync/permissions'
import { useDocs, useMe } from '../sync/store'
import type { Day } from '../sync/types'
import { DayChips, LiveLinks } from '../ui/bits'
import { Icon, Sheet } from '../ui/kit'
import { DayMap } from './DayMap'
import { ApproveRow, ConflictsCard, DayHeader, DayNotes, IdeasCard, LastLiftRow, MoveCard, ShareSheet, SkiPlanCard, SuggestionsCard } from './DayParts'
import { AddBlockSheet, Timeline } from './Timeline'
import { tr } from '../i18n'

export function Days({ date }: { date?: string }) {
  const days = useDays()
  const now = useNow()
  const pager = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<string | undefined>(() => (date && /^\d{4}-\d\d-\d\d$/.test(date) ? date : undefined))
  const start = active ?? focusDate(days, now.date)
  const idx = Math.max(0, days.findIndex((d) => d.date === start))
  const settled = useRef(false)
  const jumping = useRef(false)
  const calmT = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Land on the right day without animation, then follow swipes.
  useLayoutEffect(() => {
    const el = pager.current
    if (!el || !days.length || settled.current) return
    el.scrollLeft = idx * el.clientWidth
    settled.current = true
    if (!active) setActive(days[idx]?.date)
  }, [days.length, idx, active])

  useEffect(() => {
    if (active && location.pathname !== `/days/${active}`) history.replaceState(history.state, '', `/days/${active}${location.search}`)
  }, [active])

  const jump = (d: string) => {
    const el = pager.current
    const i = days.findIndex((x) => x.date === d)
    if (!el || i < 0) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    jumping.current = true
    el.scrollTo({ left: i * el.clientWidth, behavior: calm ? 'auto' : 'smooth' })
    setActive(d)
  }

  return (
    <div className="fixed inset-y-0 left-1/2 -translate-x-1/2 w-full max-w-[34rem] flex flex-col bg-bg" data-testid="days">
      <div className="safe-t bg-bg z-10 border-b border-line">
        <div className="py-2"><DayChips days={days} value={active} onChange={jump} today={now.date} /></div>
      </div>
      <div ref={pager} className="daysnap noscroll flex-1 min-h-0" data-testid="day-pager"
        onScroll={(e) => {
          const el = e.currentTarget
          const read = () => { const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth)); const d = days[i]?.date; if (d && Math.abs(el.scrollLeft - i * el.clientWidth) < 6) setActive(d) }
          // While a chip tap is scrolling the pager, wait until it stops. A finger swipe updates at once.
          clearTimeout(calmT.current)
          calmT.current = setTimeout(() => { jumping.current = false; read() }, 120)
          if (!jumping.current) read()
        }}>
        {days.map((d) => <section key={d.date} data-date={d.date} aria-label={shortDate(d.date)}><DayView day={d} current={d.date === (active ?? days[idx]?.date)} nowMin={d.date === now.date ? now.min : undefined} /></section>)}
      </div>
    </div>
  )
}

function DayView({ day, nowMin, current }: { day: Day; nowMin?: number; current: boolean }) {
  const me = useMe()
  const trip = useTrip()
  const [, go] = useLocation()
  const [share, setShare] = useState(false)
  const [add, setAdd] = useState(false)
  const [idea, setIdea] = useState(false)
  const [note, setNote] = useState('')
  const msgs = useDocs<{ ch: string }>('msg')
  const admin = isAdmin(me)
  const chat = msgs.filter((m) => m.data.ch === day.date).length
  return (
    <div className="pb-[8rem]">
      <DayHeader day={day} />
      {/* One round plus at the side of the day: add a step (admin) or suggest one (family). */}
      {current && admin && <button type="button" aria-label={tr('Add')} disabled={day.locked} data-testid="day-add"
        onClick={() => setAdd(true)}
        className="press fixed z-20 right-4 grid place-items-center w-14 h-14 rounded-full bg-ink text-bg disabled:opacity-40" style={{ bottom: 'calc(6.4rem + env(safe-area-inset-bottom, 0px))', boxShadow: 'var(--shadow-lift)' }}>
        <Icon name="plus" size={26} stroke={2.6} />
      </button>}
      <div className="mt-3"><DayMap day={day} /></div>
      {admin && <div className="hscroll noscroll mt-3">
        <button type="button" className="chip press shrink-0" onClick={() => setShare(true)} data-testid="day-share"><Icon name="share" size={18} />{tr('Share')}</button>
        <button type="button" className="chip press shrink-0" aria-pressed={!!day.locked} data-testid="day-lock"
          onClick={() => { saveDay({ ...day, locked: !day.locked }); toast(day.locked ? tr('Day unlocked.') : tr('Day locked. Nobody can move it by accident.'), 'ok') }}>
          <Icon name="lock" size={18} />{day.locked ? tr('Locked') : tr('Lock day')}
        </button>
        <button type="button" className="chip press shrink-0" onClick={() => go(`/advisor?day=${day.date}`)}><Icon name="spark" size={18} />{tr('Advisor')}</button>
        <button type="button" className="chip press shrink-0" onClick={() => go(`/family?seg=chat&ch=${day.date}`)} data-testid="day-chat"><Icon name="chat" size={18} />{tr('Day chat')}{chat ? ` ${chat}` : ''}</button>
        <button type="button" className="chip press shrink-0" onClick={() => go(`/dress?day=${day.date}`)}><Icon name="shirt" size={18} />{tr('Wear')}</button>
      </div>}
      {/* The family sees the day itself: where it goes and what happens, in order. Planning tools stay with the admins. */}
      <div className="space-y-3.5 mt-3.5">
        {admin && <><ConflictsCard day={day} editable /><SuggestionsCard date={day.date} title={tr('Ideas for this day')} /><LastLiftRow day={day} /></>}
        <Timeline day={day} editable={admin} nowMin={nowMin} />
        {admin && <>
          <ApproveRow day={day} />
          <MoveCard day={day} />
          <SkiPlanCard day={day} />
          <DayNotes day={day} />
          <IdeasCard day={day} editable />
          <div className="mx-4"><LiveLinks trip={trip} only={['weather', 'snow', 'lifts']} /></div>
        </>}
      </div>
      <ShareSheet day={day} open={share} onClose={() => setShare(false)} />
      <AddBlockSheet day={day} open={add} onClose={() => setAdd(false)} />
      <Sheet open={idea} onClose={() => setIdea(false)} title={tr('Suggest for {0}', { 0: shortDate(day.date) })}>
        <p className="text-ink2">{tr('Dru changes the plan. Your idea goes to him and the family can vote on it.')}</p>
        <textarea className="field mt-3" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('For example: sledging after lunch')} maxLength={300} />
        <button type="button" className="btn btn-pine press w-full mt-3" disabled={!note.trim()} onClick={() => { suggest({ type: 'note', date: day.date, title: note.trim() }); setNote(''); setIdea(false) }}>{tr('Send to Dru')}</button>
      </Sheet>
    </div>
  )
}
