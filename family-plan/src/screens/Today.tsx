import { useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { MORE_LINKS } from '../app'
import { dressFor } from '../advisor/engine'
import { useCtx } from '../advisor/useCtx'
import { focusDate, setTick, useDays, useMembers, useNow, useTrip } from '../lib/select'
import { daysBetween, dur, hm } from '../lib/time'
import { currentBlock, endOf, leaveAt, nextBlock, travelMin } from '../lib/timeline'
import { isAdmin } from '../sync/permissions'
import { useApp, useDocs, useMe } from '../sync/store'
import type { Block, Day } from '../sync/types'
import { LiveLinks, MemberAvatar, SyncPill } from '../ui/bits'
import { ArtTile } from '../ui/art'
import { Icon, typeColor } from '../ui/kit'
import { ApproveRow, ConflictsCard, DayHeader, DriverPicker, LastLiftRow, MoveCard, ShareSheet, SuggestionsCard } from './DayParts'
import { AddBlockSheet, Timeline } from './Timeline'
import { tr } from '../i18n'
import { buzz } from '../lib/bus'

function NowNext({ day, nowMin, isToday }: { day: Day; nowMin: number; isToday: boolean }) {
  const cur = isToday ? currentBlock(day.blocks, nowMin) : undefined
  const live = cur && nowMin < Math.max(endOf(cur), cur.start + 1) ? cur : undefined
  const nxt = isToday ? nextBlock(day.blocks, nowMin) : nextBlock(day.blocks, -1)
  if (!live && !nxt) return null
  const card = (b: Block, label: React.ReactNode) => (
    <div className="card p-6">
      <p className="text-ink2 text-[0.875rem]">{label}</p>
      <div className="flex items-center gap-3 mt-2 text-[1.375rem] num">
        <span>{b.label ?? hm(b.start)}</span>
        <i className="flex-1 h-px bg-line" />
        {b.dur > 0 && <span>{hm(endOf(b))}</span>}
      </div>
      <p className="text-[1.0625rem] font-medium mt-3 leading-snug">{b.title}</p>
      {travelMin(b) > 0 && <p className="text-ink2 text-[0.875rem] mt-1">{tr('Leave by')} <span className="num">{hm(leaveAt(b))}</span></p>}
    </div>
  )
  return (
    <div className="mx-6 space-y-4" data-testid="now-next">
      {live && card(live, tr('Now'))}
      {nxt && card(nxt, isToday ? <>{tr('Next at')} <span className="num">{nxt.label ?? hm(nxt.start)}</span>{nxt.start - nowMin > 0 && nxt.start - nowMin < 600 ? tr(', in {0}', { 0: dur(nxt.start - nowMin) }) : ''}</> : tr('First up at'))}
    </div>
  )
}

function FamilyStrip() {
  const members = useMembers().filter((m) => m.role !== 'friend')
  const app = useApp()
  const status = useDocs<{ text: string }>('status')
  const st = useMemo(() => new Map(status.map((s) => [s.id.slice(7), s.data.text])), [status])
  if (members.length < 2) return null
  return (
    <Link href="/family" className="press mx-4 card px-4 py-3 flex items-center gap-3" data-testid="family-strip">
      <span className="flex -space-x-2">
        {members.slice(0, 5).map((m) => <MemberAvatar key={m.id} id={m.id} name={m.name} color={m.color} size={38} ring={app.presence.includes(m.id)} />)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{members.filter((m) => app.presence.includes(m.id)).length} {tr('of')} {members.length} {tr('online')}</span>
        <span className="block text-ink2 text-[0.94rem] truncate">{members.filter((m) => st.get(m.id)).map((m) => `${m.name}: ${st.get(m.id)}`).join(', ') || tr('Tap to see who is where')}</span>
      </span>
      <Icon name="right" className="text-ink2" />
    </Link>
  )
}

/** The simple view: one step, very large, with one button. Made for Mum. */
export const simpleOn = (person?: string | null): boolean => { const v = localStorage.getItem('bozel-simple'); return v ? v === '1' : person === 'mum' }

function BigNext({ day, nowMin, isToday, person, onAll }: { day: Day; nowMin: number; isToday: boolean; person?: string | null; onAll: () => void }) {
  const mine = day.blocks.filter((b) => !person || !b.ppl?.length || b.ppl.includes(person))
  const ticks = useDocs<{ done: boolean }>('tick')
  const doneIds = new Set(ticks.filter((x) => x.data.done).map((x) => x.id.slice(5)))
  const left = mine.filter((b) => !doneIds.has(b.id))
  const b = (isToday ? left.find((x) => endOf(x) > nowMin) : undefined) ?? left[0]
  if (!b) return <div className="mx-4 card p-6 text-center" data-testid="big-next"><p className="serif text-[2rem]">{tr('All done for today.')}</p></div>
  const place = b.travel?.to
  return (
    <div className="mx-4 card p-5" data-testid="big-next">
      <p className="text-ink2 font-bold text-[1.2rem]">{isToday && b.start <= nowMin ? tr('Now') : tr('Next')}</p>
      <p className="num font-extrabold text-[3.4rem] leading-none mt-1">{b.label ?? hm(b.start)}</p>
      <p className="font-extrabold text-[1.9rem] leading-tight mt-3">{b.title}</p>
      {place && <p className="text-[1.3rem] mt-2">{place}</p>}
      {travelMin(b) > 0 && <p className="text-[1.3rem] font-bold mt-2">{tr('Leave by')} <span className="num">{hm(leaveAt(b))}</span></p>}
      <button type="button" className="btn btn-pine press w-full mt-5 !min-h-[4.4rem] !text-[1.5rem]" data-testid="big-done" onClick={() => { setTick(b.id, true); buzz([10, 30, 14]) }}>{tr('Done')}</button>
      <button type="button" className="btn btn-line press w-full mt-3 !min-h-[3.4rem] !text-[1.15rem]" data-testid="big-all" onClick={onAll}>{tr('See the whole day')}</button>
    </div>
  )
}

export function Today() {
  const days = useDays()
  const now = useNow()
  const trip = useTrip()
  const me = useMe()
  const ctx = useCtx()
  const [, go] = useLocation()
  const [share, setShare] = useState(false)
  const [add, setAdd] = useState(false)
  const [simple, setSimple] = useState(() => simpleOn(me?.person))
  const date = focusDate(days, now.date)
  const day = days.find((d) => d.date === date)
  if (!day || !trip) return null
  const isToday = day.date === now.date
  const admin = isAdmin(me)
  const until = daysBetween(now.date, trip.start)
  const when = until > 1 ? tr('Starts in {0} days', { 0: until }) : until === 1 ? tr('Starts tomorrow') : now.date > trip.end ? tr('The week is over') : tr('Day {0} of {1}', { 0: daysBetween(trip.start, now.date) + 1, 1: daysBetween(trip.start, trip.end) + 1 })

  const first = day.blocks.find((b) => travelMin(b) > 0 || b.type === 'drive')
  const wear = dressFor(day, ctx).map((id) => ctx.guides.find((g) => g.id === id)?.title).filter(Boolean)[0]
  return (
    <div data-testid="today">
      <DayHeader day={day} tall>
        <div className="flex items-center gap-3 mb-5 min-h-[3rem]">
          <span className="text-ink2 text-[0.875rem] flex-1" data-testid="trip-when">{when}</span>
          <SyncPill />
          {admin && <Link href="/admin" className="press font-semibold text-pine min-h-[3rem] grid place-items-center px-1" data-testid="admin-link">{tr('Admin')}</Link>}
          {me && <Link href="/settings" aria-label={tr('Settings and my profile')} className="press rounded-full"><MemberAvatar id={me.id} name={me.name} color={me.color} size={36} /></Link>}
        </div>
      </DayHeader>

      <div className="space-y-4 mt-6">
        {simple ? <BigNext day={day} nowMin={now.min} isToday={isToday} person={me?.person} onAll={() => setSimple(false)} /> : <>
        <NowNext day={day} nowMin={now.min} isToday={isToday} />

        <div className="px-6 pt-4 flex items-center gap-2">
          <h2 className="serif flex-1">{isToday ? tr('Today, step by step') : tr('The day, step by step')}</h2>
          {admin && <button type="button" className="btn btn-soft press" onClick={() => setShare(true)} aria-label={tr('Share this day')} data-testid="today-share"><Icon name="share" size={20} /></button>}
          {admin && <button type="button" className="btn btn-soft press" onClick={() => setAdd(true)} aria-label={tr('Add to this day')} data-testid="today-add"><Icon name="plus" size={20} /></button>}
        </div>
        <Timeline day={day} editable={admin} nowMin={isToday ? now.min : undefined} />
        <div className="mx-6 card divide-y divide-line px-2" data-testid="today-facts">
          {first && <p className="px-4 py-3.5 text-[1.08rem]"><span className="text-ink2">{tr('Leave the house')}</span> <span className="num font-extrabold text-[1.25rem]">{hm(first.type === 'drive' ? first.start : leaveAt(first))}</span></p>}
          {wear && <Link href={`/dress?day=${day.date}`} className="press flex items-center gap-2 px-4 py-3.5 text-[1.08rem]"><span className="flex-1 min-w-0"><span className="text-ink2">{tr('Wear')}</span> <span className="font-bold">{wear}</span></span><Icon name="right" className="text-ink2 shrink-0" /></Link>}
          {trip.links?.weather?.[0] && <a href={trip.links.weather[0].u} target="_blank" rel="noreferrer" className="press flex items-center gap-2 px-4 py-3.5 text-[1.08rem]"><span className="flex-1"><span className="text-ink2">{tr('Weather')}</span> <span className="font-bold">{tr('Open the forecast')}</span></span><Icon name="ext" className="text-ink2 shrink-0" /></a>}
        </div>
        <Link href="/ask" className="press mx-6 card px-6 py-5 flex items-center gap-3" data-testid="ask-link"><span className="flex-1"><span className="block text-ink2 text-[0.875rem]">{tr('A question about the trip?')}</span><span className="block text-[1.0625rem] font-medium">{tr('Ask Claude')}</span></span><Icon name="right" className="text-ink2" /></Link>
        <SuggestionsCard />
        {admin && <><ConflictsCard day={day} editable /><LastLiftRow day={day} /><ApproveRow day={day} /></>}
        </>}
      </div>
      <ShareSheet day={day} open={share} onClose={() => setShare(false)} />
      <AddBlockSheet day={day} open={add} onClose={() => setAdd(false)} />
    </div>
  )
}
