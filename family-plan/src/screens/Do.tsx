import { useMemo, useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { actWarnings, addActToDay } from '../lib/actions'
import { focusDate, useActs, useDays, useNow, useTrip, useVotes } from '../lib/select'
import { hm, shortDate, toMin } from '../lib/time'
import { isAdmin } from '../sync/permissions'
import { useMe } from '../sync/store'
import type { Act, ActCat } from '../sync/types'
import { Comments, DayChips, Fact, VoteBar } from '../ui/bits'
import { ACT_ART, ArtTile, toneFor } from '../ui/art'
import { Chip, Empty, Icon, mapsUrl, Note, PageHead, Seg, Sheet, Sources, Tbc, tel } from '../ui/kit'
import { tr } from '../i18n'
import { hideIdea, useHidden } from '../lib/hidden'
import { HiddenNote } from './Eat'

type A = Act & { id: string }
const CAT: { k: string; t: string; icon: string; cats: ActCat[] }[] = [
  { k: 'apres', t: tr('Après'), icon: 'glass', cats: ['apres'] },
  { k: 'spa', t: tr('Spa'), icon: 'waves', cats: ['spa'] },
  { k: 'snow', t: tr('Sledging'), icon: 'snow', cats: ['sledge'] },
  { k: 'animals', t: tr('Dogs and horses'), icon: 'paw', cats: ['dogsled', 'horse'] },
  { k: 'event', t: tr('Christmas events'), icon: 'star', cats: ['event'] },
  { k: 'easy', t: tr('Easy days'), icon: 'home', cats: ['shop', 'rest', 'other'] },
]
const RANKS = [tr('Best party'), tr('Best family après'), tr('Best sunset terrace'), tr('Best late night, Dru and sister only')]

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

export function Do({ embed }: { embed?: 'apres' | 'spa' | 'activity' } = {}) {
  const search = useSearch()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const [, go] = useLocation()
  const acts = useActs() as A[]
  const [seg, setSeg] = useState<'all' | 'apres'>(() => (q.get('seg') === 'apres' ? 'apres' : 'all'))
  const [f, setF] = useState<F>(EMPTY)
  const [open, setOpen] = useState<string | null>(() => q.get('open'))
  const hidden = useHidden()
  const planDays = useDays()
  const planned = useMemo(() => new Set(planDays.flatMap((d) => d.blocks.map((b) => b.actId).filter(Boolean) as string[])), [planDays])
  const list = useMemo(() => acts.filter((a) => (embed ? (embed === 'activity' ? a.cat !== 'apres' && a.cat !== 'spa' : a.cat === embed) : actMatches(a, f))).sort((a, b) => Number(!!a.adultsOnly) - Number(!!b.adultsOnly) || a.name.localeCompare(b.name)), [acts, f, embed])
  const cur = acts.find((a) => a.id === open)
  const set = (p: Partial<F>) => setF((x) => ({ ...x, ...p }))
  const on = Object.values(f).filter(Boolean).length

  return (
    <div data-testid="do">
      {!embed && <>
      <PageHead title={tr('Do')} photo="huskies" sub={tr('Après, spa, sledging and Christmas events. Every warning comes from the research.')} />
      <div className="px-4 mt-1"><Seg label={tr('Section')} value={seg} onChange={setSeg} options={[{ v: 'all', t: tr('Things to do') }, { v: 'apres', t: tr('Après guide') }]} /></div>
      </>}
      {seg === 'all' && (
        <>
          {!embed && <>
          <div className="hscroll noscroll mt-3" role="group" aria-label={tr('Kind')}>
            {CAT.map((c) => <Chip key={c.k} on={f.cat === c.k} onClick={() => set({ cat: f.cat === c.k ? null : c.k })} icon={c.icon}>{c.t}</Chip>)}
          </div>
          <div className="hscroll noscroll mt-2" role="group" aria-label={tr('Who and when')}>
            <Chip on={f.all} onClick={() => set({ all: !f.all })}>{tr('All of us')}</Chip>
            <Chip on={f.brother} onClick={() => set({ brother: !f.brother })}>{tr('Fine for brother')}</Chip>
            <Chip on={f.mum} onClick={() => set({ mum: !f.mum })}>{tr('Fine for Mum')}</Chip>
            <Chip on={f.aston} onClick={() => set({ aston: !f.aston })} icon="paw">{tr('Aston can come')}</Chip>
            <Chip on={f.weather} onClick={() => set({ weather: !f.weather })}>{tr('Bad weather')}</Chip>
            <Chip on={f.book} onClick={() => set({ book: !f.book })}>{tr('Book ahead')}</Chip>
          </div>
          <div className="px-4 mt-3 flex items-center gap-3">
            <p className="font-semibold num flex-1" data-testid="act-count">{list.length} {tr('of')} {acts.length} {tr('ideas')}</p>
            {on > 0 && <button type="button" className="btn btn-line press !min-h-[2.6rem]" onClick={() => setF(EMPTY)}>{tr('Clear filters')}</button>}
          </div>
          </>}
          <ul className="px-4 mt-3 space-y-3">
            {list.filter((a) => !hidden.has(a.id) && planned.has(a.id)).map((a) => <li key={a.id}><ActCard a={a} planned onOpen={() => setOpen(a.id)} /></li>)}
          </ul>
          {list.some((a) => !hidden.has(a.id) && !planned.has(a.id)) && <p className="px-4 mt-5 font-bold text-[1.08rem]">{tr('Ideas')}</p>}
          <ul className="px-4 mt-2 space-y-2.5">
            {list.filter((a) => !hidden.has(a.id) && !planned.has(a.id)).map((a) => <li key={a.id}><ActCard a={a} planned={false} onOpen={() => setOpen(a.id)} /></li>)}
          </ul>
          <HiddenNote n={list.filter((a) => hidden.has(a.id)).length} prefix="act:" />
          {list.length === 0 && <Empty icon="peak" title={tr('Nothing matches')}>{tr('Take one filter off.')}</Empty>}
        </>
      )}
      {seg === 'apres' && <ApresGuide acts={acts} onOpen={setOpen} />}
      {cur && <ActSheet a={cur} onClose={() => { setOpen(null); if (q.get('open')) go('/do', { replace: true }) }} />}
    </div>
  )
}

function ActCard({ a, planned, onOpen }: { a: A; planned: boolean; onOpen: () => void }) {
  const v = useVotes(a.id)
  const warn = actWarnings(a)
  // Not on any day yet: a dashed row with Add and X.
  if (!planned) return (
    <div className="idearow flex items-center gap-2 pl-4 pr-2 py-2">
      <button type="button" onClick={onOpen} className="press flex-1 min-w-0 text-left py-1" data-testid={`act-${a.id.slice(4)}`}>
        <span className="block font-bold text-[1.08rem] leading-snug">{a.name}</span>
        <span className="block text-ink2 truncate">{a.village}</span>
        {warn[0] && <span className="flex gap-1.5 items-start text-warn text-[0.93rem] font-semibold mt-0.5"><Icon name="warn" size={16} className="mt-0.5 shrink-0" /><span className="clamp2">{warn[0]}</span></span>}
      </button>
      <button type="button" className="btn btn-line press !min-h-[2.75rem] !px-4" onClick={onOpen}>{tr('Add')}</button>
      <button type="button" className="press w-11 h-11 shrink-0 rounded-full grid place-items-center text-ink2" aria-label={tr('Hide this idea')} onClick={() => hideIdea(a.id)} data-testid="idea-hide"><Icon name="x" size={20} /></button>
    </div>
  )
  return (
    <button type="button" onClick={onOpen} className="press card w-full text-left p-4" data-testid={`act-${a.id.slice(4)}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-[1.12rem] leading-snug">{a.name}</p>
          <p className="text-ink2">{a.village}</p>
          {warn[0] && <p className="flex gap-1.5 items-start text-warn text-[0.93rem] font-semibold mt-1"><Icon name="warn" size={16} className="mt-0.5 shrink-0" /><span className="clamp2">{warn[0]}</span></p>}
        </div>
        {v.up > 0 && <span className="tag"><Icon name="thumb" size={13} /><span className="num">{v.up}</span></span>}
        <span className="tag tag-pine">{tr('In the plan')}</span>
      </div>
    </button>
  )
}

export function ActSheet({ a, onClose }: { a: A; onClose: () => void }) {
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
        {a.adultsOnly && <span className="tag tag-warn">{tr('Adults only')}</span>}
        {a.family && <span className="tag tag-pine">{tr('All of us')}</span>}
      </div>
      <p className="mt-3 text-[1.04rem]">{a.what}</p>
      {warn.length > 0 && (
        <div className="mt-3 rounded-2xl bg-warnsoft text-warn px-3.5 py-3" role="alert" data-testid="act-warnings">
          <ul className="space-y-1.5">{warn.map((w) => <li key={w} className="flex gap-2 items-start font-semibold"><Icon name="warn" size={19} className="mt-0.5 shrink-0" />{w}</li>)}</ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2 mt-4 empty:hidden">
        {a.phone && <a className="btn btn-pine press" href={tel(a.phone)}><Icon name="phone" size={19} />{a.phone}</a>}
        {url && <a className="btn btn-soft press" href={url} target="_blank" rel="noreferrer noopener"><Icon name="link" size={19} />{a.bookUrl ? tr('Booking page') : tr('Website')}</a>}
        <a className="btn btn-soft press" href={mapsUrl(`${a.name} ${a.village}`)} target="_blank" rel="noreferrer noopener"><Icon name="map" size={19} />{tr('Map')}</a>
      </div>
      <div className="card px-4 py-1 mt-4">
        <Fact label={tr('When')}>{a.when}</Fact>
        <Fact label={tr('Price')}>{a.price ?? tr('To confirm')}</Fact>
        <Fact label={tr('Best day')}>{a.best}</Fact>
        <Fact label={tr('Best time')}>{a.peak}</Fact>
        <Fact label={tr('Music')}>{a.music}</Fact>
        <Fact label={tr('Crowd')}>{a.crowd}</Fact>
        <Fact label={tr('Brother, 14')}>{a.minor ? `${a.minor === 'yes' ? tr('Yes') : a.minor === 'limited' ? tr('With limits') : tr('No')}.${a.minorNote ? ` ${a.minorNote}` : ''}` : undefined}</Fact>
        <Fact label={tr('Aston')}>{a.dog === 'yes' ? tr('Can come') : a.dog === 'no' ? tr('Cannot come') : tr('To confirm')}</Fact>
        <Fact label={tr('Last lift and getting back')}>{a.lastLift}</Fact>
        <Fact label={tr('Ski access')}>{a.skiAccess}</Fact>
        <Fact label={tr('Taxi')}>{a.taxi}</Fact>
        <Fact label={tr('Entry and tables')}>{a.entry}</Fact>
        <Fact label={tr('Drive from Bozel')}>{a.driveMin != null ? tr('About {0} minutes', { 0: a.driveMin }) : undefined}</Fact>
        <Fact label={tr('Dress')}>{a.dress}</Fact>
      </div>
      {admin && <Tbc items={a.tbc} />}

      {blocked
        ? <div className="mt-5"><Note kind="warn">{tr('Not on offer for this trip: it is 18 plus and the family does things together.')}</Note></div>
        : (
          <>
            <p className="font-bold mt-5 mb-2">{admin ? tr('Add to a day') : tr('Suggest for a day')}</p>
            <div className="-mx-4"><DayChips days={days} value={date} onChange={setDate} today={now.date} /></div>
            <label className="block mt-2.5"><span className="font-semibold">{tr('Start')}</span><input type="time" step={300} className="field num mt-1" value={time} onChange={(e) => setTime(e.target.value)} data-testid="act-time" /></label>
            <button type="button" className="btn btn-pine press w-full mt-3" disabled={!day || !time} data-testid="act-add"
              onClick={() => { addActToDay(day!.date, a.id, a, toMin(time)); onClose(); if (admin) go(`/days/${day!.date}`) }}>
              {admin ? tr('Add to {0} at {1}', { 0: day ? shortDate(day.date) : tr('a day'), 1: time ? hm(toMin(time)) : '' }) : tr('Send to Dru')}
            </button>
          </>
        )}

      <p className="font-bold mt-6 mb-2">{tr('Family vote')}</p>
      <VoteBar target={a.id} />
      <div className="mt-3"><Comments target={a.id} placeholder={tr('Say what you think')} /></div>
      {admin && <Sources src={a.src} checked={a.checked} />}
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
        <span className="font-bold">{tr('House rules.')}</span>
        <ul className="mt-1 space-y-1 list-disc pl-4">
          {(rules.length ? rules : [tr('A sober driver is named at breakfast.'), tr('Never ski or drive after drinking.')]).map((r) => <li key={r}>{r}</li>)}
        </ul>
      </Note>
      <h2 className="font-bold text-[1.2rem] mt-5 mb-2">{tr('Our picks')}</h2>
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
      <h2 className="font-bold text-[1.2rem] mt-7 mb-2">{tr('Every venue')}</h2>
      <ul className="space-y-3">
        {apres.map((a) => (
          <li key={a.id}>
            <button type="button" className="press card w-full text-left p-4" onClick={() => onOpen(a.id)} data-testid={`apres-${a.id.slice(4)}`}>
              <span className="flex items-start gap-2">
                <span className="flex-1 min-w-0"><span className="block font-bold text-[1.1rem]">{a.name}</span><span className="block text-ink2">{a.village}</span></span>
                {a.adultsOnly ? <span className="tag tag-warn">{tr('Adults only')}</span> : a.family ? <span className="tag tag-pine">{tr('Family')}</span> : <span className="tag">{tr('Mixed')}</span>}
              </span>
              <span className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 mt-2.5 text-[0.97rem]">
                {a.best && <><span className="font-bold text-ink2">{tr('Best day')}</span><span>{a.best}</span></>}
                {a.peak && <><span className="font-bold text-ink2">{tr('Best time')}</span><span className="num">{a.peak}</span></>}
                {a.music && <><span className="font-bold text-ink2">{tr('Music')}</span><span>{a.music}</span></>}
                {a.crowd && <><span className="font-bold text-ink2">{tr('Crowd')}</span><span>{a.crowd}</span></>}
                {a.lastLift && <><span className="font-bold text-ink2">{tr('Last lift')}</span><span>{a.lastLift}</span></>}
                {a.minor && <><span className="font-bold text-ink2">{tr('Brother')}</span><span>{a.minor === 'yes' ? tr('Yes') : a.minor === 'limited' ? tr('With limits') : tr('No')}{a.minorNote ? `: ${a.minorNote}` : ''}</span></>}
              </span>
              {a.tbc?.length ? <span className="block mt-2 text-warn text-[0.94rem] font-semibold">{tr('To confirm:')} {a.tbc.join(', ')}.</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
