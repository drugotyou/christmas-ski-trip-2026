import { useMemo, useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { actWarnings, addActToDay } from '../lib/actions'
import { focusDate, useActs, useDays, useNow, useTrip, useVotes } from '../lib/select'
import { hm, shortDate, toMin } from '../lib/time'
import { isAdmin } from '../sync/permissions'
import { useMe } from '../sync/store'
import type { Act, ActCat } from '../sync/types'
import { Comments, DayChips, Fact, VoteBar } from '../ui/bits'
import { Chip, Empty, Icon, mapsUrl, Note, PageHead, Seg, Sheet, Sources, Tbc, tel } from '../ui/kit'

type A = Act & { id: string }
const CAT: { k: string; t: string; icon: string; cats: ActCat[] }[] = [
  { k: 'apres', t: 'Après', icon: 'glass', cats: ['apres'] },
  { k: 'spa', t: 'Spa', icon: 'waves', cats: ['spa'] },
  { k: 'snow', t: 'Sledging', icon: 'snow', cats: ['sledge'] },
  { k: 'animals', t: 'Dogs and horses', icon: 'paw', cats: ['dogsled', 'horse'] },
  { k: 'event', t: 'Christmas events', icon: 'star', cats: ['event'] },
  { k: 'easy', t: 'Easy days', icon: 'home', cats: ['shop', 'rest', 'other'] },
]
const CAT_ICON: Record<string, string> = { apres: 'glass', spa: 'waves', dogsled: 'paw', horse: 'paw', sledge: 'snow', event: 'star', shop: 'bag', rest: 'home', other: 'star' }
const RANKS = ['Best party', 'Best family après', 'Best sunset terrace', 'Best late night, Dru and sister only']

interface F { cat: string | null; all: boolean; brother: boolean; mum: boolean; aston: boolean; weather: boolean; book: boolean }
const EMPTY: F = { cat: null, all: false, brother: false, mum: false, aston: false, weather: false, book: false }

export function actMatches(a: Act, f: F): boolean {
  if (f.cat && !CAT.find((c) => c.k === f.cat)!.cats.includes(a.cat)) return false
  if (f.all && !a.family) return false
  if (f.brother && (a.minor === 'no' || a.adultsOnly)) return false
  if (f.mum && !a.mum) return false
  if (f.aston && a.dog !== 'yes') return false
  if (f.weather && !a.weather) return false
  if (f.book && !a.bookAhead) return false
  return true
}

export function Do() {
  const search = useSearch()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const [, go] = useLocation()
  const acts = useActs() as A[]
  const [seg, setSeg] = useState<'all' | 'apres'>(() => (q.get('seg') === 'apres' ? 'apres' : 'all'))
  const [f, setF] = useState<F>(EMPTY)
  const [open, setOpen] = useState<string | null>(() => q.get('open'))
  const list = useMemo(() => acts.filter((a) => actMatches(a, f)).sort((a, b) => Number(!!a.adultsOnly) - Number(!!b.adultsOnly) || a.name.localeCompare(b.name)), [acts, f])
  const cur = acts.find((a) => a.id === open)
  const set = (p: Partial<F>) => setF((x) => ({ ...x, ...p }))
  const on = Object.values(f).filter(Boolean).length

  return (
    <div data-testid="do">
      <PageHead title="Do" sub="Après, spa, sledging and Christmas events. Every warning comes from the research." />
      <div className="px-4 mt-1"><Seg label="Section" value={seg} onChange={setSeg} options={[{ v: 'all', t: 'Things to do' }, { v: 'apres', t: 'Après guide' }]} /></div>
      {seg === 'all' && (
        <>
          <div className="hscroll noscroll mt-3" role="group" aria-label="Kind">
            {CAT.map((c) => <Chip key={c.k} on={f.cat === c.k} onClick={() => set({ cat: f.cat === c.k ? null : c.k })} icon={c.icon}>{c.t}</Chip>)}
          </div>
          <div className="hscroll noscroll mt-2" role="group" aria-label="Who and when">
            <Chip on={f.all} onClick={() => set({ all: !f.all })}>All of us</Chip>
            <Chip on={f.brother} onClick={() => set({ brother: !f.brother })}>Fine for brother</Chip>
            <Chip on={f.mum} onClick={() => set({ mum: !f.mum })}>Fine for Mum</Chip>
            <Chip on={f.aston} onClick={() => set({ aston: !f.aston })} icon="paw">Aston can come</Chip>
            <Chip on={f.weather} onClick={() => set({ weather: !f.weather })}>Bad weather</Chip>
            <Chip on={f.book} onClick={() => set({ book: !f.book })}>Book ahead</Chip>
          </div>
          <div className="px-4 mt-3 flex items-center gap-3">
            <p className="font-semibold num flex-1" data-testid="act-count">{list.length} of {acts.length} ideas</p>
            {on > 0 && <button type="button" className="btn btn-line press !min-h-[2.6rem]" onClick={() => setF(EMPTY)}>Clear filters</button>}
          </div>
          <ul className="px-4 mt-3 space-y-3">
            {list.map((a) => <li key={a.id}><ActCard a={a} onOpen={() => setOpen(a.id)} /></li>)}
          </ul>
          {list.length === 0 && <Empty icon="peak" title="Nothing matches">Take one filter off.</Empty>}
        </>
      )}
      {seg === 'apres' && <ApresGuide acts={acts} onOpen={setOpen} />}
      {cur && <ActSheet a={cur} onClose={() => { setOpen(null); if (q.get('open')) go('/do', { replace: true }) }} />}
    </div>
  )
}

function ActCard({ a, onOpen }: { a: A; onOpen: () => void }) {
  const v = useVotes(a.id)
  const warn = actWarnings(a)
  return (
    <button type="button" onClick={onOpen} className="press card w-full text-left p-4" data-testid={`act-${a.id.slice(4)}`}>
      <div className="flex items-start gap-3">
        <span className="grid place-items-center w-11 h-11 rounded-2xl bg-surface2 text-pine shrink-0"><Icon name={CAT_ICON[a.cat] ?? 'star'} /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-[1.12rem] leading-snug">{a.name}</p>
          <p className="text-ink2">{a.village}</p>
        </div>
      </div>
      <p className="mt-2 clamp3">{a.what}</p>
      <div className="flex flex-wrap gap-1.5 mt-2.5">
        {a.ranks?.map((k) => <span key={k} className="tag tag-wood"><Icon name="star" size={13} />{k}</span>)}
        {a.price && <span className="tag">{a.price.length > 30 ? 'Price inside' : a.price}</span>}
        {!a.price && <span className="tag tag-warn">Price: to confirm</span>}
        {a.bookAhead && <span className="tag">Book ahead</span>}
        {v.up > 0 && <span className="tag"><Icon name="thumb" size={13} /><span className="num">{v.up}</span></span>}
      </div>
      {warn.length > 0 && (
        <ul className="mt-2.5 space-y-1">
          {warn.slice(0, 2).map((w) => <li key={w} className="flex gap-2 items-start text-warn text-[0.95rem] font-semibold"><Icon name="warn" size={17} className="mt-0.5 shrink-0" />{w}</li>)}
        </ul>
      )}
    </button>
  )
}

function ActSheet({ a, onClose }: { a: A; onClose: () => void }) {
  const me = useMe()
  const days = useDays()
  const now = useNow()
  const [, go] = useLocation()
  const [date, setDate] = useState<string | undefined>(() => focusDate(days, now.date))
  const [time, setTime] = useState(a.cat === 'apres' ? '15:30' : a.cat === 'event' ? '17:00' : '15:00')
  const admin = isAdmin(me)
  const day = days.find((d) => d.date === date)
  const warn = actWarnings(a, day)
  const blocked = a.cat === 'other' && a.adultsOnly && a.minor === 'no'
  const url = a.bookUrl ?? a.web
  return (
    <Sheet open onClose={onClose} title={a.name}>
      <p className="text-ink2 -mt-1">{a.village}</p>
      <div className="flex flex-wrap gap-1.5 mt-2.5 empty:hidden">
        {a.ranks?.map((k) => <span key={k} className="tag tag-wood"><Icon name="star" size={13} />{k}</span>)}
        {a.adultsOnly && <span className="tag tag-warn">Adults only</span>}
        {a.family && <span className="tag tag-pine">All of us</span>}
      </div>
      <p className="mt-3 text-[1.04rem]">{a.what}</p>
      {warn.length > 0 && (
        <div className="mt-3 rounded-2xl bg-warnsoft text-warn px-3.5 py-3" role="alert" data-testid="act-warnings">
          <ul className="space-y-1.5">{warn.map((w) => <li key={w} className="flex gap-2 items-start font-semibold"><Icon name="warn" size={19} className="mt-0.5 shrink-0" />{w}</li>)}</ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2 mt-4 empty:hidden">
        {a.phone && <a className="btn btn-pine press" href={tel(a.phone)}><Icon name="phone" size={19} />{a.phone}</a>}
        {url && <a className="btn btn-soft press" href={url} target="_blank" rel="noreferrer noopener"><Icon name="link" size={19} />{a.bookUrl ? 'Booking page' : 'Website'}</a>}
        <a className="btn btn-soft press" href={mapsUrl(`${a.name} ${a.village}`)} target="_blank" rel="noreferrer noopener"><Icon name="map" size={19} />Map</a>
      </div>
      <div className="card px-4 py-1 mt-4">
        <Fact label="When">{a.when}</Fact>
        <Fact label="Price">{a.price ?? 'To confirm'}</Fact>
        <Fact label="Best day">{a.best}</Fact>
        <Fact label="Best time">{a.peak}</Fact>
        <Fact label="Music">{a.music}</Fact>
        <Fact label="Crowd">{a.crowd}</Fact>
        <Fact label="Brother, 14">{a.minor ? `${a.minor === 'yes' ? 'Yes' : a.minor === 'limited' ? 'With limits' : 'No'}.${a.minorNote ? ` ${a.minorNote}` : ''}` : undefined}</Fact>
        <Fact label="Aston">{a.dog === 'yes' ? 'Can come' : a.dog === 'no' ? 'Cannot come' : 'To confirm'}</Fact>
        <Fact label="Last lift and getting back">{a.lastLift}</Fact>
        <Fact label="Ski access">{a.skiAccess}</Fact>
        <Fact label="Taxi">{a.taxi}</Fact>
        <Fact label="Entry and tables">{a.entry}</Fact>
        <Fact label="Drive from Bozel">{a.driveMin != null ? `About ${a.driveMin} minutes` : undefined}</Fact>
        <Fact label="Dress">{a.dress}</Fact>
      </div>
      <Tbc items={a.tbc} />

      {blocked
        ? <div className="mt-5"><Note kind="warn">Not on offer for this trip: it is 18 plus and the family does things together.</Note></div>
        : (
          <>
            <p className="font-bold mt-5 mb-2">{admin ? 'Add to a day' : 'Suggest for a day'}</p>
            <div className="-mx-4"><DayChips days={days} value={date} onChange={setDate} today={now.date} /></div>
            <label className="block mt-2.5"><span className="font-semibold">Start</span><input type="time" step={300} className="field num mt-1" value={time} onChange={(e) => setTime(e.target.value)} data-testid="act-time" /></label>
            <button type="button" className="btn btn-pine press w-full mt-3" disabled={!day || !time} data-testid="act-add"
              onClick={() => { addActToDay(day!.date, a.id, a, toMin(time)); onClose(); if (admin) go(`/days/${day!.date}`) }}>
              {admin ? `Add to ${day ? shortDate(day.date) : 'a day'} at ${time ? hm(toMin(time)) : ''}` : 'Send to Dru'}
            </button>
          </>
        )}

      <p className="font-bold mt-6 mb-2">Family vote</p>
      <VoteBar target={a.id} />
      <div className="mt-3"><Comments target={a.id} placeholder="Say what you think" /></div>
      <Sources src={a.src} checked={a.checked} />
    </Sheet>
  )
}

function ApresGuide({ acts, onOpen }: { acts: A[]; onOpen: (id: string) => void }) {
  const apres = acts.filter((a) => a.cat === 'apres')
  const trip = useTrip()
  const rules = (trip?.rules ?? []).filter((r) => /driver|drinking|après|alcohol|Aston stays/i.test(r))
  const ranked = RANKS.map((l) => ({ l, a: apres.find((x) => x.ranks?.includes(l)) })).filter((x) => x.a)
  return (
    <div className="px-4 mt-4">
      <Note kind="warn">
        <span className="font-bold">House rules.</span>
        <ul className="mt-1 space-y-1 list-disc pl-4">
          {(rules.length ? rules : ['A sober driver is named at breakfast.', 'Never ski or drive after drinking.']).map((r) => <li key={r}>{r}</li>)}
        </ul>
      </Note>
      <h2 className="font-bold text-[1.2rem] mt-5 mb-2">Our picks</h2>
      <ul className="space-y-3">
        {ranked.map(({ l, a }) => (
          <li key={l}>
            <button type="button" className="press card w-full text-left p-4" onClick={() => onOpen(a!.id)} data-testid="apres-rank">
              <span className="tag tag-wood"><Icon name="star" size={13} />{l}</span>
              <span className="block font-bold text-[1.14rem] mt-2">{a!.name}</span>
              <span className="block text-ink2">{a!.village}</span>
              <span className="block mt-1.5">{a!.what}</span>
            </button>
          </li>
        ))}
      </ul>
      <h2 className="font-bold text-[1.2rem] mt-7 mb-2">Every venue</h2>
      <ul className="space-y-3">
        {apres.map((a) => (
          <li key={a.id}>
            <button type="button" className="press card w-full text-left p-4" onClick={() => onOpen(a.id)} data-testid={`apres-${a.id.slice(4)}`}>
              <span className="flex items-start gap-2">
                <span className="flex-1 min-w-0"><span className="block font-bold text-[1.1rem]">{a.name}</span><span className="block text-ink2">{a.village}</span></span>
                {a.adultsOnly ? <span className="tag tag-warn">Adults only</span> : a.family ? <span className="tag tag-pine">Family</span> : <span className="tag">Mixed</span>}
              </span>
              <span className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 mt-2.5 text-[0.97rem]">
                {a.best && <><span className="font-bold text-ink2">Best day</span><span>{a.best}</span></>}
                {a.peak && <><span className="font-bold text-ink2">Best time</span><span className="num">{a.peak}</span></>}
                {a.music && <><span className="font-bold text-ink2">Music</span><span>{a.music}</span></>}
                {a.crowd && <><span className="font-bold text-ink2">Crowd</span><span>{a.crowd}</span></>}
                {a.lastLift && <><span className="font-bold text-ink2">Last lift</span><span>{a.lastLift}</span></>}
                {a.minor && <><span className="font-bold text-ink2">Brother</span><span>{a.minor === 'yes' ? 'Yes' : a.minor === 'limited' ? 'With limits' : 'No'}{a.minorNote ? `: ${a.minorNote}` : ''}</span></>}
              </span>
              {a.tbc?.length ? <span className="block mt-2 text-warn text-[0.94rem] font-semibold">To confirm: {a.tbc.join(', ')}.</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
