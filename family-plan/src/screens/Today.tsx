import { useMemo, useState } from 'react'
import { Link, useLocation } from 'wouter'
import { MORE_LINKS } from '../app'
import { dayAdvice } from '../advisor/engine'
import { useCtx } from '../advisor/useCtx'
import { focusDate, useDays, useMembers, useNow, useTrip } from '../lib/select'
import { daysBetween, dur, hm } from '../lib/time'
import { currentBlock, endOf, leaveAt, nextBlock, travelMin } from '../lib/timeline'
import { isAdmin } from '../sync/permissions'
import { useApp, useDocs, useMe } from '../sync/store'
import type { Day } from '../sync/types'
import { LiveLinks, SyncPill } from '../ui/bits'
import { Avatar, Icon, TYPE_ICON, typeColor } from '../ui/kit'
import { ApproveRow, ConflictsCard, DayHeader, DriverPicker, LastLiftRow, MoveCard, ShareSheet, SuggestionsCard } from './DayParts'
import { AddBlockSheet, Timeline } from './Timeline'

function NowNext({ day, nowMin, isToday }: { day: Day; nowMin: number; isToday: boolean }) {
  const cur = isToday ? currentBlock(day.blocks, nowMin) : undefined
  const live = cur && nowMin < Math.max(endOf(cur), cur.start + 1) ? cur : undefined
  const nxt = isToday ? nextBlock(day.blocks, nowMin) : nextBlock(day.blocks, -1)
  if (!live && !nxt) return null
  return (
    <div className="mx-4 card overflow-hidden" data-testid="now-next">
      {live && (
        <div className="p-4 flex gap-3 items-center" style={typeColor(live.type)}>
          <span className="grid place-items-center w-12 h-12 rounded-2xl shrink-0 text-white" style={{ background: 'var(--tc)' }}><Icon name={TYPE_ICON[live.type]} size={26} /></span>
          <div className="min-w-0">
            <p className="font-bold text-[0.95rem]" style={{ color: 'var(--tc)' }}>Now{live.dur ? <>, until <span className="num">{hm(endOf(live))}</span></> : null}</p>
            <p className="font-bold text-[1.22rem] leading-snug">{live.title}</p>
          </div>
        </div>
      )}
      {nxt && (
        <div className={`p-4 flex gap-3 items-center ${live ? 'border-t border-line' : ''}`} style={typeColor(nxt.type)}>
          <span className="grid place-items-center w-12 h-12 rounded-2xl shrink-0 bg-surface2" style={{ color: 'var(--tc)' }}><Icon name={TYPE_ICON[nxt.type]} size={26} /></span>
          <div className="min-w-0">
            <p className="font-bold text-[0.95rem] text-ink2">{isToday ? <>Next at <span className="num">{nxt.label ?? hm(nxt.start)}</span>{nxt.start - nowMin > 0 && nxt.start - nowMin < 600 ? `, in ${dur(nxt.start - nowMin)}` : ''}</> : <>First up at <span className="num">{nxt.label ?? hm(nxt.start)}</span></>}</p>
            <p className="font-bold text-[1.12rem] leading-snug">{nxt.title}</p>
            {travelMin(nxt) > 0 && <p className="text-[0.95rem] font-semibold" style={{ color: 'var(--t-drive)' }}>Leave by <span className="num">{hm(leaveAt(nxt))}</span></p>}
          </div>
        </div>
      )}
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
        {members.slice(0, 5).map((m) => <Avatar key={m.id} name={m.name} color={m.color} size={38} ring={app.presence.includes(m.id)} />)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{members.filter((m) => app.presence.includes(m.id)).length} of {members.length} online</span>
        <span className="block text-ink2 text-[0.94rem] truncate">{members.filter((m) => st.get(m.id)).map((m) => `${m.name}: ${st.get(m.id)}`).join(', ') || 'Tap to see who is where'}</span>
      </span>
      <Icon name="right" className="text-ink2" />
    </Link>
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
  const date = focusDate(days, now.date)
  const day = days.find((d) => d.date === date)
  const advice = useMemo(() => (day ? dayAdvice(day, ctx) : undefined), [day, ctx])
  if (!day || !trip) return null
  const isToday = day.date === now.date
  const admin = isAdmin(me)
  const until = daysBetween(now.date, trip.start)
  const when = until > 1 ? `Starts in ${until} days` : until === 1 ? 'Starts tomorrow' : now.date > trip.end ? 'The week is over' : `Day ${daysBetween(trip.start, now.date) + 1} of ${daysBetween(trip.start, trip.end) + 1}`
  const top = advice?.lines.filter((l) => l.tone === 'warn').slice(0, 2) ?? []

  return (
    <div data-testid="today">
      <DayHeader day={day} tall>
        <div className="absolute top-0 inset-x-0 p-3 safe-t flex items-center gap-2">
          <span className="tag !bg-white/90 !text-[#0f2a20] mt-2" data-testid="trip-when">{when}</span>
          <span className="flex-1" />
          <span className="mt-2"><SyncPill /></span>
          {me && <Link href="/settings" aria-label="Settings and my profile" className="press mt-2 rounded-full" style={{ boxShadow: '0 0 0 3px rgb(255 255 255 / 0.9)' }}><Avatar name={me.name} color={me.color} size={40} /></Link>}
        </div>
      </DayHeader>

      <div className="space-y-3.5 mt-4">
        <NowNext day={day} nowMin={now.min} isToday={isToday} />
        <ConflictsCard day={day} editable={admin} />
        <SuggestionsCard />
        <LastLiftRow day={day} />
        {day.blocks.some((b) => b.tags?.includes('alcohol')) && <div className="mx-4 card p-4"><DriverPicker date={day.date} /></div>}

        {advice && (
          <button type="button" className="press mx-4 card p-4 text-left w-[calc(100%-2rem)] block" onClick={() => go(`/advisor?day=${day.date}`)} data-testid="advisor-card">
            <span className="flex items-center gap-2 font-bold text-[1.1rem]"><Icon name="spark" className="text-pine" />Advisor for {isToday ? 'today' : 'the first day'}<Icon name="right" className="text-ink2 ml-auto" /></span>
            <span className="block mt-1.5">{advice.lines[0]?.text}</span>
            {top.map((l) => <span key={l.title + l.text} className="flex gap-2 items-start mt-2 text-warn"><Icon name="warn" size={18} className="mt-0.5 shrink-0" /><span className="clamp2"><span className="font-bold">{l.title}. </span>{l.text}</span></span>)}
          </button>
        )}

        <div className="hscroll noscroll">
          {MORE_LINKS.slice(0, 5).map((m) => (
            <Link key={m.to} href={m.to === '/move' || m.to === '/dress' ? `${m.to}?day=${day.date}` : m.to} className="chip press shrink-0 !min-h-[3rem] !text-[1rem]"><Icon name={m.icon} size={20} className="text-pine" />{m.label}</Link>
          ))}
        </div>

        <FamilyStrip />

        <div className="px-4 pt-2 flex items-center gap-2">
          <h2 className="serif text-[1.5rem] flex-1">{isToday ? 'Today, step by step' : 'The day, step by step'}</h2>
          <button type="button" className="btn btn-soft press" onClick={() => setShare(true)} aria-label="Share this day" data-testid="today-share"><Icon name="share" size={20} /></button>
          {admin && <button type="button" className="btn btn-soft press" onClick={() => setAdd(true)} aria-label="Add to this day" data-testid="today-add"><Icon name="plus" size={20} /></button>}
        </div>
        <Timeline day={day} editable={admin} nowMin={isToday ? now.min : undefined} />
        <ApproveRow day={day} />
        <MoveCard day={day} />
        <div className="mx-4"><LiveLinks trip={trip} only={['weather', 'snow', 'lifts']} /></div>
        <p className="mx-4 text-ink2 text-[0.94rem]">Facts checked on {trip.checked}. Anything marked to confirm has not been verified.</p>
      </div>
      <ShareSheet day={day} open={share} onClose={() => setShare(false)} />
      <AddBlockSheet day={day} open={add} onClose={() => setAdd(false)} />
    </div>
  )
}
