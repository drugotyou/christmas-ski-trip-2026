import { useMemo, useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { dressFor } from '../advisor/engine'
import { useCtx } from '../advisor/useCtx'
import { buzz } from '../lib/bus'
import { focusDate, memberName, useDays, useGuides, useNow, useTrip } from '../lib/select'
import { dur, shortDate } from '../lib/time'
import { movement } from '../lib/timeline'
import { put, useDocs, useMe } from '../sync/store'
import { DayChips, Fact, LiveLinks } from '../ui/bits'
import { Chip, Icon, Note, PageHead, Section, Sources } from '../ui/kit'
import { DriverPicker } from './DayParts'
import { tr } from '../i18n'

function useDayParam() {
  const search = useSearch()
  const days = useDays()
  const now = useNow()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const [date, setDate] = useState<string | undefined>(() => q.get('day') ?? undefined)
  const d = date ?? focusDate(days, now.date)
  return { days, now, date: d, setDate, day: days.find((x) => x.date === d) }
}

// ---------- Move ----------

export function Move() {
  const [, go] = useLocation()
  const { days, now, date, setDate, day } = useDayParam()
  const trip = useTrip()
  const guides = useGuides('move')
  const mv = useMemo(() => (day ? movement(day.blocks) : undefined), [day])
  const total = useMemo(() => days.reduce((s, d) => s + movement(d.blocks).min, 0), [days])
  const known = useMemo(() => days.reduce((s, d) => s + movement(d.blocks).cost, 0), [days])
  return (
    <div data-testid="move">
      <PageHead title={tr('Move')} photo="valthorens" sub={tr('How to get everyone there and home each day, with parking, lifts, buses and taxis.')} back={() => go('/')} />
      <div className="mt-2"><DayChips days={days} value={date} onChange={setDate} today={now.date} /></div>
      {day && (
        <div className="mx-4 mt-3 card p-4" data-testid="move-day">
          <p className="font-semibold text-pine">{shortDate(day.date)}</p>
          <h2 className="font-bold text-[1.2rem]">{day.move?.mode ?? tr('On foot')}</h2>
          {day.move && <p className="mt-1">{day.move.text}</p>}
          {mv && <p className="mt-2 font-semibold num">{tr('About')} {dur(mv.min)} {tr('on the move,')} {mv.legs} {mv.legs === 1 ? tr('leg') : tr('legs')}</p>}
          <p className="text-ink2 text-[0.95rem]">{mv && mv.cost > 0 ? tr('Known road cost: EUR {0}. ', { 0: mv.cost.toFixed(2) }) : ''}{tr('Fuel, tolls and parking past the free period: to confirm.')}</p>
          {day.ski?.parking && <div className="mt-2"><Fact label={tr('Parking today')}>{day.ski.parking}</Fact></div>}
          <div className="mt-3"><DriverPicker date={day.date} /></div>
        </div>
      )}
      <div className="mx-4 mt-3 card p-4">
        <p className="font-bold">{tr('The whole week')}</p>
        <p className="num mt-0.5">{tr('About')} {dur(total)} {tr('on the move across')} {days.length} {tr('days.')}</p>
        <p className="text-ink2 text-[0.95rem]">{known > 0 ? tr('Known road cost so far: EUR {0}. ', { 0: known.toFixed(2) }) : tr('No road cost is confirmed yet. ')}{tr('These totals come from the timeline and change when it changes.')}</p>
      </div>
      <Section title={tr('Place by place')}>
        <div className="mx-4 space-y-2.5">
          {guides.map((g) => (
            <details key={g.id} className="card group" data-testid={`guide-${g.id.slice(6)}`}>
              <summary className="press-row list-none flex items-center gap-3 px-4 py-3.5 min-h-[3.6rem] cursor-pointer rounded-[1.25rem]">
                <span className="flex-1 font-bold text-[1.06rem]">{g.title}</span>
                <Icon name="down" className="text-ink2 transition-transform group-open:rotate-180" />
              </summary>
              <div className="px-4 pb-4">
                <Fact label={tr('Drive')}>{g.drive}</Fact>
                <Fact label={tr('Parking')}>{g.park}</Fact>
                <Fact label={tr('Lifts')}>{g.lift}</Fact>
                <Fact label={tr('Bus and taxi')}>{g.bus}</Fact>
                <Fact label={tr('Mum')}>{g.mum}</Fact>
                <Fact label={tr('Tip')}>{g.tip}</Fact>
                <Sources src={g.src} checked={g.checked} />
              </div>
            </details>
          ))}
        </div>
      </Section>
      <div className="mx-4 mt-6"><LiveLinks trip={trip} only={['roads', 'lifts']} /></div>
      {trip?.carKit && <div className="mx-4 mt-3"><Note><span className="font-bold">{tr('Keep in the car.')} </span>{trip.carKit}</Note></div>}
    </div>
  )
}

// ---------- Dress ----------

const WHO: [string, string][] = [['all', tr('Everyone')], ['dru', tr('Dru')], ['sister', tr('Sister')], ['brother', tr('Brother')], ['mum', tr('Mum')]]

export function Dress() {
  const [, go] = useLocation()
  const { days, now, date, setDate, day } = useDayParam()
  const me = useMe()
  const trip = useTrip()
  const ctx = useCtx()
  const guides = useGuides('dress')
  const ids = useMemo(() => (day ? dressFor(day, ctx) : []), [day, ctx])
  const forDay = ids.map((id) => guides.find((g) => g.id === id)).filter(Boolean) as typeof guides
  const others = guides.filter((g) => !ids.includes(g.id))
  const card = (g: (typeof guides)[number], open: boolean) => (
    <details key={g.id} className="card group" open={open} data-testid={`dress-${g.id.slice(12)}`}>
      <summary className="press-row list-none flex items-center gap-3 px-4 py-3.5 min-h-[3.6rem] cursor-pointer rounded-[1.25rem]">
        <span className="flex-1"><span className="block font-bold text-[1.06rem]">{g.title}</span>{g.code && <span className="block text-ink2 text-[0.94rem]">{tr('Dress code:')} {g.code}</span>}</span>
        <Icon name="down" className="text-ink2 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 pb-4">
        {WHO.map(([k, label]) => (g[k] ? (
          <div key={k} className={`py-2.5 border-b border-line last:border-b-0 ${me?.person === k ? 'bg-pinesoft -mx-2 px-2 rounded-xl border-b-0' : ''}`}>
            <p className="text-[0.9rem] font-bold text-ink2">{label}{me?.person === k ? ` (${tr('You').toLowerCase()})` : ''}</p>
            <p className="mt-0.5">{g[k]}</p>
          </div>
        ) : null))}
        <Fact label={tr('Avoid')}>{g.avoid}</Fact>
        <Fact label={tr('Keep in the car')}>{g.car}</Fact>
        <p className="text-ink2 text-[0.92rem] mt-2">{tr('Checked')} {g.checked}{tr('. Dress codes are our reading of each place, not a rule they publish, unless a source says so.')}</p>
      </div>
    </details>
  )
  return (
    <div data-testid="dress">
      <PageHead title={tr('Dress')} photo="meribel" sub={tr('What to wear for each part of the day, person by person.')} back={() => go('/')} />
      <div className="mt-2"><DayChips days={days} value={date} onChange={setDate} today={now.date} /></div>
      {day && (
        <Section title={tr('For {0}', { 0: shortDate(day.date) })}>
          <div className="mx-4 space-y-2.5">{forDay.length ? forDay.map((g, i) => card(g, i === 0)) : <p className="text-ink2">{tr('Nothing special for this day.')}</p>}</div>
        </Section>
      )}
      <div className="mx-4 mt-4"><Note><span className="font-bold">{tr('Check the forecast before you dress.')}</span> {tr('This app does not show live weather.')} {trip?.weatherTurns}</Note></div>
      <div className="mx-4 mt-3"><LiveLinks trip={trip} only={['weather']} /></div>
      <Section title={tr('Every situation')}><div className="mx-4 space-y-2.5">{others.map((g) => card(g, false))}</div></Section>
      <div className="mx-4 mt-5"><button type="button" className="btn btn-soft press w-full" onClick={() => go('/packing')}><Icon name="bag" size={19} />{tr('Open the packing lists')}</button></div>
    </div>
  )
}

// ---------- Packing ----------

interface Pack { name: string; order: number; items: { id: string; t: string }[] }

export function Packing() {
  const [, go] = useLocation()
  const me = useMe()
  const packs = useDocs<Pack>('pack')
  const ticks = useDocs<{ done: boolean; by: string; at: string }>('ptick')
  const lists = useMemo(() => packs.map((p) => ({ key: p.id.slice(5), ...p.data })).sort((a, b) => a.order - b.order), [packs])
  const [who, setWho] = useState<string | undefined>(() => me?.person ?? undefined)
  const cur = lists.find((l) => l.key === who) ?? lists[0]
  const done = useMemo(() => new Map(ticks.map((t) => [t.id, t.data])), [ticks])
  if (!cur) return <div><PageHead title={tr('Packing')} back={() => go('/')} /><p className="px-4 text-ink2">{tr('No lists yet.')}</p></div>
  const n = cur.items.filter((i) => done.get(`ptick:${cur.key}:${i.id}`)?.done).length
  const count = (l: (typeof lists)[number]) => l.items.filter((i) => done.get(`ptick:${l.key}:${i.id}`)?.done).length
  return (
    <div data-testid="packing">
      <PageHead title={tr('Packing')} photo="latania" sub={tr('One list each, plus Aston and the car. Tick as you pack: everyone sees it.')} back={() => go('/')} />
      <div className="hscroll noscroll mt-2" role="tablist" aria-label={tr('Whose list')}>
        {lists.map((l) => <Chip key={l.key} on={cur.key === l.key} onClick={() => setWho(l.key)}>{l.name} <span className="num">{count(l)}/{l.items.length}</span></Chip>)}
      </div>
      <div className="mx-4 mt-4">
        <div className="flex items-end gap-2">
          <h2 className="serif text-[1.5rem] flex-1">{cur.name}</h2>
          <p className="num font-bold" data-testid="pack-count">{n} {tr('of')} {cur.items.length} {tr('packed')}</p>
        </div>
        <div className="h-3 rounded-full bg-surface2 mt-2 overflow-hidden border border-line" role="progressbar" aria-valuemin={0} aria-valuemax={cur.items.length} aria-valuenow={n}>
          <div className="h-full bg-pine rounded-full transition-[width] duration-300" style={{ width: `${cur.items.length ? (n / cur.items.length) * 100 : 0}%` }} />
        </div>
      </div>
      <ul className="mx-4 mt-3 card divide-y divide-line">
        {cur.items.map((i) => {
          const id = `ptick:${cur.key}:${i.id}`
          const on = !!done.get(id)?.done
          return (
            <li key={i.id}>
              <button type="button" role="checkbox" aria-checked={on} className="press-row w-full flex items-center gap-3.5 px-4 min-h-[3.6rem] text-left" data-testid={`pack-${i.id}`}
                onClick={() => { put(id, { done: !on, by: me?.id ?? '', at: new Date().toISOString() }); buzz(on ? 5 : 10) }}>
                <span className={`grid place-items-center w-9 h-9 rounded-full border-[3px] shrink-0 ${on ? 'bg-pine border-pine text-onpine' : 'border-line'}`}>{on && <Icon name="check" size={20} stroke={3.2} />}</span>
                <span className={`flex-1 text-[1.04rem] ${on ? 'line-through opacity-70' : ''}`}>{i.t}</span>
                {on && done.get(id)!.by !== me?.id && <span className="text-[0.88rem] text-ink2">{memberName(done.get(id)!.by)}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      <div className="mx-4 mt-4"><button type="button" className="btn btn-soft press w-full" onClick={() => go('/dress')}><Icon name="shirt" size={19} />{tr('What to wear, day by day')}</button></div>
    </div>
  )
}
