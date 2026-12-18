import { useMemo, useState } from 'react'
import { useLocation } from 'wouter'
import { useCtx } from '../advisor/useCtx'
import { applySuggestion, declineSuggestion, setLastLift, type Sugg } from '../lib/actions'
import { buzz, toast } from '../lib/bus'
import { buildIcs } from '../lib/ics'
import { allDays, deleteDoc, memberName, saveDay, useBookings, usePeople, useTrip } from '../lib/select'
import { copyText, dayPdf, dayText, download, shareFile, shareText, whatsappUrl } from '../lib/share'
import { ago, clock, dur, hm, longDate, shortDate, toMin } from '../lib/time'
import { addBlock, findConflicts, movement, sortBlocks } from '../lib/timeline'
import { isAdmin } from '../sync/permissions'
import { put, remove, uid, useData, useDocs, useMe } from '../sync/store'
import type { Block, Day } from '../sync/types'
import { Fact, StatusTag, VoteBar } from '../ui/bits'
import { Icon, Note, Sheet, Sources } from '../ui/kit'
import { hideIdea, useHidden } from '../lib/hidden'
import { HiddenNote } from './Eat'
import { tr } from '../i18n'

export function DayHeader({ day, tall, children }: { day: Day; tall?: boolean; children?: React.ReactNode }) {
  const approved = useData<{ by: string; at: string }>(`approve:${day.date}`)
  return (
    <div className={`photo-head ${tall ? 'h-[17.5rem]' : 'h-[13.5rem]'}`}>
      <img src={`/photos/${day.photo}.webp`} alt="" loading="lazy" />
      <div className="scrim" />
      {children}
      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          <span className="tag !bg-white/90 !text-[#0f2a20]">{day.kicker}</span>
          {day.locked && <span className="tag !bg-white/90 !text-[#0f2a20]"><Icon name="lock" size={14} />{tr('Locked')}</span>}
          {approved && <span className="tag !bg-white/90 !text-[#0f2a20]"><Icon name="check" size={14} stroke={3} />{tr('Approved by Dru')}</span>}
        </div>
        <p className="font-semibold text-[1.02rem]" style={{ textShadow: '0 1px 8px rgb(0 0 0 / 0.5)' }}>{longDate(day.date)}</p>
        <h1 className="serif text-[1.72rem]" style={{ textShadow: '0 1px 10px rgb(0 0 0 / 0.55)' }}>{day.title}</h1>
      </div>
    </div>
  )
}

export function ConflictsCard({ day, editable }: { day: Day; editable: boolean }) {
  const list = useMemo(() => findConflicts(day).filter((c) => c.kind !== 'nolift'), [day])
  if (!list.length) return null
  return (
    <div className="mx-4 rounded-[1.25rem] bg-warnsoft text-warn p-4" role="alert" data-testid="conflicts-card">
      <p className="font-bold text-[1.08rem] flex items-center gap-2"><Icon name="warn" size={21} />{list.length === 1 ? tr('One thing does not add up') : tr('{0} things do not add up', { 0: list.length })}</p>
      <ul className="mt-2 space-y-2.5">
        {list.map((c) => (
          <li key={c.key}>
            <p>{c.text}</p>
            {c.fix && editable && !day.locked && <button type="button" className="press mt-1.5 min-h-[2.75rem] px-3.5 rounded-full border-2 border-current font-bold" onClick={() => { saveDay({ ...day, blocks: c.fix!(day.blocks) }); buzz(10) }}>{c.fixLabel}</button>}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function LastLiftRow({ day }: { day: Day }) {
  const me = useMe()
  const trip = useTrip()
  const [val, setVal] = useState(day.lastLift != null ? hm(day.lastLift) : '')
  const [open, setOpen] = useState(false)
  if (!day.blocks.some((b) => b.tags?.includes('lift'))) return null
  const admin = isAdmin(me)
  const live = trip?.links.lifts[0]
  return (
    <div className="mx-4 card p-4" data-testid="lastlift">
      <div className="flex items-center gap-3">
        <span className="grid place-items-center w-11 h-11 rounded-2xl bg-surface2 text-pine shrink-0"><Icon name="gondola" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-ink2 font-semibold text-[0.94rem]">{tr('Last lift')}</p>
          <p className="font-bold text-[1.15rem] num leading-tight" data-testid="lastlift-value">{day.lastLift != null ? hm(day.lastLift) : tr('Not entered')}</p>
        </div>
        <button type="button" className="btn btn-soft press" onClick={() => setOpen((o) => !o)} data-testid="lastlift-edit">{day.lastLift != null ? tr('Change') : tr('Enter')}</button>
      </div>
      <p className="text-ink2 text-[0.94rem] mt-2">{day.lastLift != null ? tr('The plan is checked against it.') : tr('Check the live lift page in the morning and type it in. The app then warns you if the plan runs past it.')}</p>
      {open && (
        <div className="mt-3">
          <div className="flex gap-2">
            <input type="time" className="field num flex-1" value={val} onChange={(e) => setVal(e.target.value)} aria-label={tr('Last lift time')} data-testid="lastlift-input" />
            <button type="button" className="btn btn-pine press" disabled={!val} data-testid="lastlift-save" onClick={() => { setLastLift(day.date, toMin(val)); setOpen(false) }}>{admin ? tr('Save') : tr('Suggest')}</button>
            {admin && day.lastLift != null && <button type="button" className="btn btn-line press" onClick={() => { setLastLift(day.date, null); setVal(''); setOpen(false) }}>{tr('Clear')}</button>}
          </div>
          {live && <a href={live.u} target="_blank" rel="noreferrer noopener" className="chip press mt-2.5">{live.t}<Icon name="ext" size={15} /></a>}
        </div>
      )}
    </div>
  )
}

export function MoveCard({ day }: { day: Day }) {
  const [, go] = useLocation()
  const mv = useMemo(() => movement(day.blocks), [day.blocks])
  if (!mv.legs && !day.move) return null
  return (
    <button type="button" className="press mx-4 card p-4 text-left flex gap-3 items-start w-[calc(100%-2rem)]" onClick={() => go(`/move?day=${day.date}`)} data-testid="move-card">
      <span className="grid place-items-center w-11 h-11 rounded-2xl bg-surface2 shrink-0" style={{ color: 'var(--t-drive)' }}><Icon name="route" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{tr('Getting around')}{day.move ? `: ${day.move.mode}` : ''}</span>
        {day.move && <span className="block mt-0.5">{day.move.text}</span>}
        <span className="block mt-1 font-semibold num" data-testid="move-total">{tr('About')} {dur(mv.min)} {tr('on the move,')} {mv.legs} {mv.legs === 1 ? tr('leg') : tr('legs')}</span>
        <span className="block text-ink2 text-[0.94rem]">{mv.cost > 0 ? tr('Known road cost: EUR {0}. ', { 0: mv.cost.toFixed(2) }) : ''}{tr('Fuel, tolls and parking: to confirm.')}</span>
      </span>
      <Icon name="right" className="text-ink2 shrink-0 mt-2" />
    </button>
  )
}

export function DriverPicker({ date }: { date: string }) {
  const people = usePeople().filter((p) => p.adult && !p.dog)
  const cur = useData<{ person: string; by: string; at: string }>(`drv:${date}`)
  const me = useMe()
  const set = (person: string) => { put(`drv:${date}`, { person: cur?.person === person ? '' : person, by: me?.id ?? '', at: new Date().toISOString() }); buzz(8) }
  return (
    <div data-testid="driver-picker">
      <p className="font-bold flex items-center gap-2"><Icon name="shield" size={20} className="text-pine" />{tr('Sober driver,')} {shortDate(date)}</p>
      <div className="flex flex-wrap gap-2 mt-2" role="radiogroup" aria-label={tr('Sober driver')}>
        {people.map((p) => <button key={p.key} type="button" role="radio" aria-checked={cur?.person === p.key} aria-pressed={cur?.person === p.key} className="chip press" onClick={() => set(p.key)} data-testid={`driver-${p.key}`}>{p.name}</button>)}
        <button type="button" role="radio" aria-checked={cur?.person === 'taxi'} aria-pressed={cur?.person === 'taxi'} className="chip press" onClick={() => set('taxi')}><Icon name="car" size={17} />{tr('Taxi')}</button>
      </div>
      <p className="text-ink2 text-[0.94rem] mt-1.5">{cur?.person ? tr('Set by {0}, {1}. Zero alcohol for the driver.', { 0: memberName(cur.by), 1: ago(cur.at) }) : tr('Name one at breakfast. Zero alcohol for the driver.')}</p>
    </div>
  )
}

export function SkiPlanCard({ day }: { day: Day }) {
  const trip = useTrip()
  const books = useBookings()
  const ticks = useDocs<{ done: boolean; by: string; at: string }>('ctick')
  const me = useMe()
  if (!day.ski) return null
  const st = (slug: string) => { const b = books.find((x) => x.id === slug); return b ? (b.state?.status ?? b.book.status ?? 'tobook') : undefined }
  const done = new Map(ticks.map((t) => [t.id, t.data]))
  const items = trip?.checklist ?? []
  const n = items.filter((i) => done.get(`ctick:${day.date}:${i.id}`)?.done).length
  return (
    <section className="mx-4 card p-4" data-testid="ski-plan" id={`ski-${day.date}`}>
      <h2 className="font-bold text-[1.15rem] flex items-center gap-2"><Icon name="ski" className="text-[color:var(--t-ski)]" />{tr('Ski plan')}</h2>
      <div className="mt-1">
        <Fact label={tr('Resort of the day')}>{day.ski.resort}</Fact>
        <Fact label={tr('Drive from Bozel')}>{day.ski.driveMin != null ? tr('About {0} minutes', { 0: day.ski.driveMin }) : undefined}</Fact>
        <Fact label={tr('Parking')}>{day.ski.parking}</Fact>
        <Fact label={tr('Mum\'s lesson and meeting point')}>{day.ski.lesson}</Fact>
        <Fact label={tr('Beginner area')}>{day.ski.beginner}</Fact>
        <Fact label={tr('Passes and rental')}>
          <span className="flex flex-wrap gap-x-3 gap-y-1.5 items-center">
            {st('passes') && <span className="flex items-center gap-1.5">{tr('Passes')} <StatusTag status={st('passes')!} /></span>}
            {st('mum-pass') && <span className="flex items-center gap-1.5">{tr('Mum\'s pass')} <StatusTag status={st('mum-pass')!} /></span>}
            {st('rental') && <span className="flex items-center gap-1.5">{tr('Rental')} <StatusTag status={st('rental')!} /></span>}
            {!st('passes') && !st('rental') && tr('To confirm')}
          </span>
        </Fact>
        <Fact label={tr('Note')}>{day.ski.note}</Fact>
      </div>
      <div className="mt-3"><DriverPicker date={day.date} /></div>
      {items.length > 0 && (
        <div className="mt-4">
          <p className="font-bold">{tr('Before you leave')} <span className="num text-ink2 font-semibold">{n} {tr('of')} {items.length}</span></p>
          <ul className="mt-1.5">
            {items.map((i) => {
              const id = `ctick:${day.date}:${i.id}`
              const on = !!done.get(id)?.done
              return (
                <li key={i.id}>
                  <button type="button" role="checkbox" aria-checked={on} className="press-row w-full flex items-center gap-3 min-h-[3.1rem] text-left" data-testid={`check-${i.id}`}
                    onClick={() => { put(id, { done: !on, by: me?.id ?? '', at: new Date().toISOString() }); buzz(on ? 5 : 10) }}>
                    <span className={`grid place-items-center w-8 h-8 rounded-full border-[3px] shrink-0 ${on ? 'bg-pine border-pine text-onpine' : 'border-line'}`}>{on && <Icon name="check" size={18} stroke={3.2} />}</span>
                    <span className={`flex-1 ${on ? 'line-through opacity-70' : ''}`}>{i.t}</span>
                    {on && <span className="text-[0.88rem] text-ink2">{memberName(done.get(id)!.by)}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}

export function IdeasCard({ day, editable }: { day: Day; editable: boolean }) {
  const hidden = useHidden()
  if (!day.ideas?.length) return null
  return (
    <section className="mx-4">
      <h2 className="font-bold text-[1.15rem] mb-2 flex items-center gap-2"><Icon name="spark" className="text-pine" />{tr('Ideas from the research')}</h2>
      <div className="space-y-2.5">
        {day.ideas.filter((idea) => !hidden.has(`idea:${day.date}:${idea.t}`)).map((idea) => {
          const added = idea.add && day.blocks.some((b) => b.title === idea.add!.title)
          return (
            <div key={idea.t} className="idearow p-4">
              <div className="flex items-start gap-2">
                <p className="font-bold flex-1 min-w-0">{idea.t}</p>
                <button type="button" className="press w-11 h-11 -mt-2 -mr-2 shrink-0 rounded-full grid place-items-center text-ink2" aria-label={tr('Hide this idea')} onClick={() => hideIdea(`idea:${day.date}:${idea.t}`)}><Icon name="x" size={20} /></button>
              </div>
              <p className="mt-1">{idea.d}</p>
              {idea.add && editable && !day.locked && (
                <button type="button" className="btn btn-soft press mt-3" disabled={!!added} data-testid="idea-add"
                  onClick={() => {
                    const b = { who: tr('Everyone'), dur: 60, type: 'activity', start: 15 * 60, title: idea.t, ...idea.add, id: `u-${uid(8)}` } as Block
                    const before = day
                    saveDay({ ...day, blocks: addBlock(day.blocks, b, false) })
                    toast(tr('Added at {0}.', { 0: hm(b.start) }), 'ok', { label: tr('Undo'), run: () => saveDay(before) })
                  }}>
                  <Icon name={added ? 'check' : 'plus'} size={19} />{added ? tr('On the plan') : tr('Add at {0}', { 0: hm(idea.add.start ?? 15 * 60) })}
                </button>
              )}
              <Sources src={idea.src} />
            </div>
          )
        })}
      </div>
      <HiddenNote n={day.ideas.filter((idea) => hidden.has(`idea:${day.date}:${idea.t}`)).length} prefix={`idea:${day.date}:`} />
    </section>
  )
}

export function DayNotes({ day }: { day: Day }) {
  return (
    <section className="mx-4 space-y-2.5">
      {day.flags?.map((f) => <Note key={f} kind="warn"><span className="font-bold">{tr('Found in research.')} </span>{f}</Note>)}
      {(day.meals || day.watch) && (
        <div className="card px-4 py-1">
          <Fact label={tr('Lunch and dinner')}>{day.meals}</Fact>
          <Fact label={tr('Watch out')}>{day.watch}</Fact>
        </div>
      )}
    </section>
  )
}

export function ShareSheet({ day, open, onClose }: { day: Day; open: boolean; onClose: () => void }) {
  const trip = useTrip()
  const [busy, setBusy] = useState(false)
  const text = useMemo(() => dayText(day), [day])
  if (!open) return null
  const ics = (days: Day[], name: string) => download(name, 'text/calendar;charset=utf-8', buildIcs(days, trip?.name ?? 'Family Plan'))
  return (
    <Sheet open onClose={onClose} title={tr('Share {0}', { 0: shortDate(day.date) })}>
      <div className="grid gap-2.5">
        <a className="btn btn-pine press !justify-start" href={whatsappUrl(text)} target="_blank" rel="noreferrer noopener" data-testid="share-whatsapp"><Icon name="chat" />{tr('Send as WhatsApp text')}</a>
        <button type="button" className="btn btn-soft press !justify-start" onClick={() => void shareText(text, day.title)} data-testid="share-text"><Icon name="share" />{tr('Share or copy the text')}</button>
        <button type="button" className="btn btn-soft press !justify-start" onClick={() => void copyText(text)} data-testid="copy-text"><Icon name="copy" />{tr('Copy the text')}</button>
        <button type="button" className="btn btn-soft press !justify-start" disabled={busy} data-testid="share-pdf"
          onClick={async () => { setBusy(true); try { const blob = await dayPdf(day, trip?.name ?? tr('Family Plan')); await shareFile(`plan-${day.date}.pdf`, 'application/pdf', blob) } catch { toast(tr('The PDF could not be made on this phone.'), 'warn') } setBusy(false) }}>
          <Icon name="ext" />{busy ? tr('Making the PDF') : tr('PDF of this day')}
        </button>
        <button type="button" className="btn btn-soft press !justify-start" onClick={() => ics([day], `plan-${day.date}.ics`)} data-testid="share-ics"><Icon name="days" />{tr('Add this day to my calendar')}</button>
        <button type="button" className="btn btn-soft press !justify-start" onClick={() => ics(allDays(), 'family-plan.ics')}><Icon name="days" />{tr('Add the whole week to my calendar')}</button>
      </div>
      <p className="text-ink2 text-[0.95rem] mt-3">{tr('The calendar file carries the reminders as alarms, so your phone rings even with the app closed. Export it again if the plan changes.')}</p>
      <pre className="card p-3.5 mt-4 whitespace-pre-wrap text-[0.94rem] select-text font-sans" data-testid="share-preview">{text}</pre>
    </Sheet>
  )
}

const SUGG_ICON: Record<string, string> = { act: 'star', rest: 'eat', replan: 'spark', lastlift: 'gondola', note: 'chat' }

export function SuggestionsCard({ date, title = tr('Ideas waiting for Dru') }: { date?: string; title?: string }) {
  const docs = useDocs<Sugg>('sugg')
  const me = useMe()
  const ctx = useCtx()
  const list = useMemo(() => docs.filter((d) => d.data.status === 'open' && (!date || d.data.date === date)).sort((a, b) => b.data.at.localeCompare(a.data.at)), [docs, date])
  if (!list.length) return null
  const admin = isAdmin(me)
  return (
    <section className="mx-4" data-testid="suggestions">
      <h2 className="font-bold text-[1.15rem] mb-2">{title} <span className="num text-ink2 font-semibold">{list.length}</span></h2>
      <div className="space-y-2.5">
        {list.map((d) => (
          <div key={d.id} className="card p-4" data-testid="suggestion">
            <div className="flex gap-3 items-start">
              <span className="grid place-items-center w-10 h-10 rounded-2xl bg-pinesoft text-pine shrink-0"><Icon name={SUGG_ICON[d.data.type] ?? 'chat'} size={20} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-snug">{d.data.title}</p>
                {d.data.text && <p className="mt-1 text-[0.96rem]">{d.data.text}</p>}
                <p className="text-ink2 text-[0.92rem] mt-0.5">{memberName(d.data.by)}, {ago(d.data.at)}{!date ? tr(', for {0}', { 0: shortDate(d.data.date) }) : ''}</p>
              </div>
            </div>
            <div className="mt-3"><VoteBar target={d.id} /></div>
            <div className="flex flex-wrap gap-2 mt-3">
              {admin && d.data.type !== 'note' && <button type="button" className="btn btn-pine press" data-testid="sugg-apply" onClick={() => applySuggestion(d.id, d.data, ctx)}><Icon name="check" size={19} />{tr('Approve and apply')}</button>}
              {admin && d.data.type === 'note' && <button type="button" className="btn btn-pine press" data-testid="sugg-apply" onClick={() => { put<Sugg>(d.id, { ...d.data, status: 'applied' }); toast(tr('Marked as done.'), 'ok') }}><Icon name="check" size={19} />{tr('Done')}</button>}
              {admin && <button type="button" className="btn btn-line press" onClick={() => declineSuggestion(d.id, d.data)}>{tr('Not this time')}</button>}
              {!admin && d.data.by === me?.id && <button type="button" className="btn btn-line press" onClick={() => remove(d.id)}>{tr('Withdraw')}</button>}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

export function ApproveRow({ day }: { day: Day }) {
  const me = useMe()
  const a = useData<{ by: string; at: string }>(`approve:${day.date}`)
  const admin = isAdmin(me)
  if (!admin && !a) return <p className="mx-4 text-ink2 text-[0.96rem]">{tr('Dru has not approved this day yet. Vote and comment in the Advisor.')}</p>
  return (
    <div className="mx-4 flex items-center gap-3">
      <p className="flex-1 min-w-0 text-[0.98rem]">{a ? <>{tr('Approved by Dru at')} <span className="num">{clock(a.at)}</span>.</> : tr('Happy with this day? Approve it so the family knows it is final.')}</p>
      {admin && (a
        ? <button type="button" className="btn btn-line press" onClick={() => deleteDoc(`approve:${day.date}`)} data-testid="unapprove">{tr('Reopen')}</button>
        : <button type="button" className="btn btn-pine press" onClick={() => { put(`approve:${day.date}`, { by: me?.id ?? '', at: new Date().toISOString() }); buzz([10, 30, 14]); toast(tr('{0} approved.', { 0: shortDate(day.date) }), 'ok') }} data-testid="approve"><Icon name="check" size={19} stroke={3} />{tr('Approve')}</button>)}
    </div>
  )
}

export const firstBlocks = (day: Day, n = 3) => sortBlocks(day.blocks).slice(0, n)
