import { useMemo, useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { dogText, priceText } from '../advisor/engine'
import { mealBlock, pickRestaurant } from '../lib/actions'
import { useBookings, useDays, useRests, useVotes } from '../lib/select'
import { copyText } from '../lib/share'
import { hm, shortDate } from '../lib/time'
import { isAdmin } from '../sync/permissions'
import { api } from '../sync/backend'
import { slotSuffix, token, useData, useMe } from '../sync/store'
import { toast } from '../lib/bus'
import { hideIdea, showIdeas, useHidden } from '../lib/hidden'
import type { Guide, Rest } from '../sync/types'
import { Comments, CopyBlock, DayChips, Fact, StatusTag, VoteBar } from '../ui/bits'
import { ArtTile, restArt, toneFor } from '../ui/art'
import { Chip, Empty, Icon, mapsUrl, Note, PageHead, Seg, Sheet, Sources, Tbc, tel } from '../ui/kit'
import { TaskSheet } from './Friend'
import { getLang, tr } from '../i18n'

type R = Rest & { id: string }
const AREA: Record<string, string> = { courchevel: tr('Courchevel'), latania: tr('La Tania'), meribel: tr('Méribel'), valthorens: tr('Val Thorens'), bozel: tr('Bozel') }
const RANK_ORDER = [tr('Best exclusive'), tr('Best value'), tr('Best family lunch'), tr('Best family dinner'), tr('Best fondue'), tr('Best terrace lunch'), tr('Best Christmas Eve'), tr('Best Christmas Day')]

interface F { meal: 'lunch' | 'dinner' | null; area: string | null; price: number | null; dog: boolean; bookNow: boolean; freeCancel: boolean; mum: boolean; terrace: boolean; fondue: boolean; vibe: 'lively' | 'quiet' | null }
const EMPTY: F = { meal: null, area: null, price: null, dog: false, bookNow: false, freeCancel: false, mum: false, terrace: false, fondue: false, vibe: null }

export function matches(r: Rest, f: F): boolean {
  if (f.meal && !r.meals.includes(f.meal)) return false
  if (f.area && r.area !== f.area) return false
  if (f.price != null && !(r.priceMax != null && r.priceMax <= f.price)) return false
  if (f.dog && r.dog !== 'yes') return false
  if (f.bookNow && !r.bookNow) return false
  if (f.freeCancel && !r.freeCancel) return false
  if (f.mum && r.mum !== 'yes') return false
  if (f.terrace && !r.terrace) return false
  if (f.fondue && !r.fondue) return false
  if (f.vibe && r.vibe !== f.vibe) return false
  return true
}

export function Eat({ embed }: { embed?: 'lunch' | 'dinner' } = {}) {
  const search = useSearch()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const [, go] = useLocation()
  const rests = useRests() as R[]
  const days = useDays()
  const [seg, setSeg] = useState<'all' | 'best' | 'brief'>(() => (q.get('seg') as any) || 'all')
  const [f, setF] = useState<F>(EMPTY)
  const [open, setOpen] = useState<string | null>(() => q.get('open'))
  const pick = q.get('pick')
  const [pickDate, pickBlock] = pick ? [pick.slice(0, 10), pick.slice(11)] : []
  const pickDay = days.find((d) => d.date === pickDate)
  const pickSlot = pickDay?.blocks.find((b) => b.id === pickBlock)
  const slot = (pickSlot?.slot ?? (pickSlot?.type === 'dinner' ? 'dinner' : 'lunch')) as 'lunch' | 'dinner'
  const eff = embed ? { ...f, meal: embed } : pick ? { ...f, meal: f.meal ?? slot } : f

  const hidden = useHidden()
  const list = useMemo(() => rests.filter((r) => matches(r, eff)).sort((a, b) => Number(!!b.inPlan) - Number(!!a.inPlan) || (b.ranks?.length ?? 0) - (a.ranks?.length ?? 0) || a.name.localeCompare(b.name)), [rests, eff])
  const allBooks = useBookings()
  const booked = useMemo(() => new Set(allBooks.map((b) => b.book.restId).filter(Boolean) as string[]), [allBooks])
  const shown = list.filter((r) => !hidden.has(r.id))
  const cur = rests.find((r) => r.id === open)
  const set = (p: Partial<F>) => setF((x) => ({ ...x, ...p }))
  const on = Object.entries(f).filter(([, v]) => v).length

  return (
    <div data-testid="eat">
      {!embed && <PageHead title={tr('Eat')} photo="bozel" sub={tr('Every table from the plan and the research, with its source.')} />}
      {!embed && <div className="px-4 mt-1"><Seg label={tr('Section')} value={seg} onChange={setSeg} options={[{ v: 'all', t: tr('Restaurants') }, { v: 'best', t: tr('Best of') }, { v: 'brief', t: tr('Brief') }]} /></div>}

      {seg === 'all' && (
        <>
          {pick && pickDay && (
            <div className="mx-4 mt-3"><Note kind="pine"><span className="font-bold">{tr('Choosing')} {slot} {tr('for')} {shortDate(pickDay.date)}.</span> {tr('Tap a place, then Choose. The timeline updates the travel time.')} <button type="button" className="underline font-bold" onClick={() => go('/eat')}>{tr('Stop choosing')}</button></Note></div>
          )}
          {!embed && <>
          <div className="hscroll noscroll mt-3" role="group" aria-label={tr('Filters')}>
            <Chip on={eff.meal === 'lunch'} onClick={() => set({ meal: f.meal === 'lunch' ? null : 'lunch' })}>{tr('Lunch')}</Chip>
            <Chip on={eff.meal === 'dinner'} onClick={() => set({ meal: f.meal === 'dinner' ? null : 'dinner' })}>{tr('Dinner')}</Chip>
            <Chip on={f.dog} onClick={() => set({ dog: !f.dog })} icon="paw">{tr('Dog allowed')}</Chip>
            <Chip on={f.mum} onClick={() => set({ mum: !f.mum })}>{tr('Mum without skis')}</Chip>
            <Chip on={f.bookNow} onClick={() => set({ bookNow: !f.bookNow })}>{tr('Book now')}</Chip>
            <Chip on={f.freeCancel} onClick={() => set({ freeCancel: !f.freeCancel })}>{tr('Free cancellation')}</Chip>
            <Chip on={f.terrace} onClick={() => set({ terrace: !f.terrace })}>{tr('Terrace')}</Chip>
            <Chip on={f.fondue} onClick={() => set({ fondue: !f.fondue })}>{tr('Fondue')}</Chip>
            <Chip on={f.vibe === 'lively'} onClick={() => set({ vibe: f.vibe === 'lively' ? null : 'lively' })}>{tr('Lively')}</Chip>
            <Chip on={f.vibe === 'quiet'} onClick={() => set({ vibe: f.vibe === 'quiet' ? null : 'quiet' })}>{tr('Quiet')}</Chip>
          </div>
          <div className="hscroll noscroll mt-2" role="group" aria-label={tr('Village and price')}>
            {Object.entries(AREA).map(([k, v]) => <Chip key={k} on={f.area === k} onClick={() => set({ area: f.area === k ? null : k })}>{v}</Chip>)}
            <Chip on={f.price === 40} onClick={() => set({ price: f.price === 40 ? null : 40 })}>{tr('Up to EUR 40 each')}</Chip>
            <Chip on={f.price === 80} onClick={() => set({ price: f.price === 80 ? null : 80 })}>{tr('Up to EUR 80 each')}</Chip>
          </div>
          <div className="px-4 mt-3 flex items-center gap-3">
            <p className="font-semibold num flex-1" data-testid="rest-count">{list.length} {tr('of')} {rests.length} {tr('places')}</p>
            {on > 0 && <button type="button" className="btn btn-line press !min-h-[2.6rem]" onClick={() => setF(EMPTY)}>{tr('Clear filters')}</button>}
          </div>
          </>}
          {f.price != null && <p className="px-4 text-ink2 text-[0.94rem] mt-1">{tr('Only places that publish a price are shown. The others are marked to confirm.')}</p>}
          {f.freeCancel && list.length === 0 && <div className="mx-4 mt-3"><Note kind="warn">{tr('No restaurant publishes free cancellation. Ask on the call, and book only if they say yes.')}</Note></div>}
          <ul className="px-4 mt-3 space-y-3">
            {shown.filter((r) => booked.has(r.id)).map((r) => <li key={r.id}><RestCard r={r} onOpen={() => setOpen(r.id)} /></li>)}
          </ul>
          {shown.some((r) => !booked.has(r.id)) && <p className="px-4 mt-5 font-bold text-[1.08rem]">{tr('Ideas')}</p>}
          <ul className="px-4 mt-2 space-y-2.5">
            {shown.filter((r) => !booked.has(r.id)).map((r) => <li key={r.id}><RestCard r={r} onOpen={() => setOpen(r.id)} /></li>)}
          </ul>
          <HiddenNote n={list.filter((r) => hidden.has(r.id)).length} prefix="rest:" />
          {list.length === 0 && !f.freeCancel && <Empty icon="eat" title={tr('Nothing matches')}>{tr('Take one filter off.')}</Empty>}
        </>
      )}

      {seg === 'best' && <BestOf rests={rests} onOpen={setOpen} />}
      {seg === 'brief' && <Brief />}

      {cur && <RestSheet r={cur} onClose={() => { setOpen(null); if (q.get('open')) go(pick ? `/eat?pick=${pick}` : '/eat', { replace: true }) }} pick={pickDay && pickBlock ? { date: pickDay.date, blockId: pickBlock, slot } : undefined} />}
    </div>
  )
}

function useRestStatus(id: string) {
  const books = useBookings()
  return useMemo(() => books.filter((b) => b.book.restId === id), [books, id])
}

function RestCard({ r, onOpen }: { r: R; onOpen: () => void }) {
  const v = useVotes(r.id)
  const tasks = useRestStatus(r.id)
  // An idea nobody has chosen yet: a dashed row with Add and X, so it never looks like part of the plan.
  if (!tasks[0]) return (
    <div className="idearow flex items-center gap-2 pl-4 pr-2 py-2">
      <button type="button" onClick={onOpen} className="press flex-1 min-w-0 text-left py-1" data-testid={`rest-${r.id.slice(5)}`}>
        <span className="block font-bold text-[1.08rem] leading-snug">{r.name}</span>
        <span className="block text-ink2 truncate">{r.village}</span>
      </button>
      <button type="button" className="btn btn-line press !min-h-[2.75rem] !px-4" onClick={onOpen}>{tr('Add')}</button>
      <button type="button" className="press w-11 h-11 shrink-0 rounded-full grid place-items-center text-ink2" aria-label={tr('Hide this idea')} onClick={() => hideIdea(r.id)} data-testid="idea-hide"><Icon name="x" size={20} /></button>
    </div>
  )
  return (
    <button type="button" onClick={onOpen} className="press card w-full text-left p-4" data-testid={`rest-${r.id.slice(5)}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-bold text-[1.14rem] leading-snug">{r.name}</p>
          <p className="text-ink2">{r.village}</p>
          {r.inPlan && <p className="text-pine font-semibold text-[0.95rem] mt-0.5">{r.inPlan}</p>}
        </div>
        {v.up > 0 && <span className="tag"><Icon name="thumb" size={13} /><span className="num">{v.up}</span></span>}
        <StatusTag status={tasks[0].state?.status ?? tasks[0].book.status ?? 'tobook'} />
      </div>
    </button>
  )
}

export function RestSheet({ r, onClose, pick }: { r: R; onClose: () => void; pick?: { date: string; blockId: string; slot: 'lunch' | 'dinner' } }) {
  const me = useMe()
  const days = useDays()
  const [, go] = useLocation()
  const tasks = useRestStatus(r.id)
  const [task, setTask] = useState<string | null>(null)
  const [date, setDate] = useState<string | undefined>(pick?.date)
  const [slot, setSlot] = useState<'lunch' | 'dinner'>(pick?.slot ?? (r.meals.includes('lunch') ? 'lunch' : 'dinner'))
  const admin = isAdmin(me)
  const day = days.find((d) => d.date === date)
  const target = day ? (pick && pick.date === date ? day.blocks.find((b) => b.id === pick.blockId) : mealBlock(day, slot)) : undefined
  const cur = tasks.find((t) => t.id === task)
  const url = r.bookUrl ?? r.web

  return (
    <>
      <Sheet open={!cur} onClose={onClose} title={r.name}>
        <p className="text-ink2 -mt-1">{r.village}</p>
        <div className="flex flex-wrap gap-1.5 mt-2.5">
          {r.inPlan && <span className="tag tag-pine">{tr('In the plan:')} {r.inPlan}</span>}
          {r.ranks?.map((k) => <span key={k} className="tag tag-wood"><Icon name="star" size={13} />{k}</span>)}
          {r.exclusive && <span className="tag">{tr('Special table')}</span>}
        </div>
        {r.why && <p className="mt-3 text-[1.04rem]">{r.why}</p>}

        <div className="flex flex-wrap gap-2 mt-4">
          {r.phone && <a className="btn btn-pine press" href={tel(r.phone)} data-testid="rest-phone"><Icon name="phone" size={19} />{r.phone}</a>}
          {url && <a className="btn btn-soft press" href={url} target="_blank" rel="noreferrer noopener"><Icon name="link" size={19} />{r.bookUrl ? tr('Booking page') : tr('Website')}</a>}
          <a className="btn btn-soft press" href={mapsUrl(`${r.name} ${r.village}`)} target="_blank" rel="noreferrer noopener"><Icon name="map" size={19} />{tr('Map')}</a>
        </div>

        <div className="card px-4 py-1 mt-4">
          <Fact label={tr('Food')}>{[r.cuisine, r.dish].filter(Boolean).join('. ')}</Fact>
          <Fact label={tr('Price per person')}>{r.priceMin != null || r.priceMax != null ? `${priceText(r)}${r.priceNote ? `. ${r.priceNote}` : ''}` : r.priceNote ?? tr('To confirm')}</Fact>
          <Fact label={tr('Aston')}>{`${dogText(r.dog)}.${r.dogNote ? ` ${r.dogNote}` : ''}`}</Fact>
          <Fact label={tr('Mum, without skis')}>{`${r.mum === 'yes' ? tr('Yes') : r.mum === 'no' ? tr('No: skiers only') : tr('To confirm')}.${r.mumNote ? ` ${r.mumNote}` : ''}`}</Fact>
          <Fact label={tr('Drive from Bozel')}>{r.driveMin != null ? tr('About {0} minutes', { 0: r.driveMin }) : r.slope ? tr('On the slopes: reached on skis or by lift') : tr('To confirm')}</Fact>
          <Fact label={tr('Ski access')}>{r.ski}</Fact>
          <Fact label={tr('Opening')}>{r.hours}</Fact>
          <Fact label={tr('How to book')}>{r.bookHow}</Fact>
          <Fact label={tr('Dress')}>{r.dress}</Fact>
          <Fact label={tr('Feel')}>{[r.vibe === 'lively' ? tr('Lively') : r.vibe === 'quiet' ? tr('Quiet') : r.vibe === 'mixed' ? tr('Mixed') : '', r.terrace ? tr('terrace') : '', r.fondue ? tr('fondue') : ''].filter(Boolean).join(', ')}</Fact>
        </div>
        {admin && <Tbc items={r.tbc} />}

        <p className="font-bold mt-5 mb-2">{tr('Booking')}</p>
        {tasks.length === 0 && <p className="text-ink2">{tr('An idea for now. Choose it for a day and it joins the booking tracker.')}</p>}
        <div className="space-y-2">
          {tasks.map((t) => (
            <button key={t.id} type="button" className="press card w-full p-3.5 flex items-center gap-3 text-left" onClick={() => setTask(t.id)} data-testid="rest-task">
              <span className="flex-1 min-w-0"><span className="block font-semibold">{t.book.title}</span><span className="block text-ink2 text-[0.94rem] num">{t.book.date ? shortDate(t.book.date) : ''}{t.book.time ? `, ${t.book.time}` : ''}{t.book.deadline ? `. Book by ${shortDate(t.book.deadline)}` : ''}</span></span>
              <StatusTag status={t.state?.status ?? t.book.status ?? 'tobook'} />
            </button>
          ))}
        </div>

        <p className="font-bold mt-5 mb-2">{admin ? tr('Choose for a day') : tr('Suggest for a day')}</p>
        <div className="-mx-4"><DayChips days={days} value={date} onChange={setDate} /></div>
        {r.meals.length > 1 && <div className="mt-2.5"><Seg label={tr('Meal')} value={slot} onChange={setSlot} options={[{ v: 'lunch', t: tr('Lunch') }, { v: 'dinner', t: tr('Dinner') }]} /></div>}
        {day && <p className="text-ink2 text-[0.96rem] mt-2">{target ? tr('Replaces: {0} at {1}.', { 0: target.title, 1: hm(target.start) }) : tr('No {0} on that day yet: one is added at {1}.', { 0: slot, 1: slot === 'lunch' ? '13:00' : '19:30' })}{slot === 'dinner' && r.driveMin != null ? tr(' Drive: {0} minutes each way.', { 0: r.driveMin }) : ''}</p>}
        <button type="button" className="btn btn-pine press w-full mt-3" disabled={!day || !r.meals.includes(slot)} data-testid="rest-choose"
          onClick={() => { pickRestaurant(day!.date, slot, r.id, r, pick && pick.date === date ? pick.blockId : undefined); onClose(); if (admin) go(`/days/${day!.date}`) }}>
          {admin ? tr('Choose for {0}', { 0: day ? shortDate(day.date) : tr('a day') }) : tr('Send to Dru')}
        </button>

        <p className="font-bold mt-6 mb-2">{tr('Family vote')}</p>
        <VoteBar target={r.id} />
        <div className="mt-3"><Comments target={r.id} placeholder={tr('Say what you think')} /></div>
        {admin && <Sources src={r.src} checked={r.checked} />}
      </Sheet>
      {cur && <TaskSheet id={cur.id} book={cur.book} onClose={() => setTask(null)} />}
    </>
  )
}

function BestOf({ rests, onOpen }: { rests: R[]; onOpen: (id: string) => void }) {
  const ranked = useMemo(() => {
    const labels = [...new Set(rests.flatMap((r) => r.ranks ?? []))].sort((a, b) => (RANK_ORDER.indexOf(a) + 99) % 99 - (RANK_ORDER.indexOf(b) + 99) % 99)
    return labels.map((l) => ({ l, r: rests.filter((r) => r.ranks?.includes(l)) }))
  }, [rests])
  const excl = rests.filter((r) => r.exclusive)
  return (
    <div className="px-4 mt-4">
      <Note>{tr('Our picks from the research on 18 December. Rankings are a judgement, not a rating: each one links to its sources.')}</Note>
      <ul className="mt-3 space-y-3">
        {ranked.map(({ l, r }) => r.map((x) => (
          <li key={l + x.id}>
            <button type="button" className="press card w-full text-left p-4" onClick={() => onOpen(x.id)} data-testid="rank-card">
              <span className="tag tag-wood"><Icon name="star" size={13} />{l}</span>
              <span className="block font-bold text-[1.14rem] mt-2">{x.name}</span>
              <span className="block text-ink2">{x.village}</span>
              <span className="block mt-1.5">{x.why ?? x.cuisine}</span>
              <span className="block mt-1.5 text-[0.96rem]">{priceText(x)}. {dogText(x.dog)}.</span>
            </button>
          </li>
        )))}
      </ul>
      <h2 className="font-bold text-[1.2rem] mt-7 mb-2">{tr('Special tables')}</h2>
      <p className="text-ink2 mb-3">{tr('The exclusive end of the valley. Book early for Christmas week, free cancellation only until the money lands.')}</p>
      <ul className="space-y-3">
        {excl.map((x) => (
          <li key={x.id}>
            <button type="button" className="press card w-full text-left p-4" onClick={() => onOpen(x.id)}>
              <span className="block font-bold text-[1.1rem]">{x.name}</span>
              <span className="block text-ink2">{x.village}</span>
              <span className="block mt-1.5">{x.why ?? x.cuisine}</span>
              <span className="flex flex-wrap gap-1.5 mt-2">
                <span className={`tag ${x.priceMax == null && x.priceMin == null ? 'tag-warn' : ''}`}>{x.priceMax != null || x.priceMin != null ? priceText(x) : tr('Price: to confirm')}</span>
                {x.dress && <span className="tag"><Icon name="shirt" size={13} />{x.dress.length > 34 ? tr('Dress code inside') : x.dress}</span>}
                {x.bookNow && <span className="tag tag-warn">{tr('Book now')}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Brief() {
  const brief = useData<Guide>('guide:brief')
  const me = useMe()
  const tasks = useBookings().filter((t) => t.book.friend)
  const [open, setOpen] = useState<string | null>(null)
  const cur = tasks.find((t) => t.id === open)
  if (!brief) return <Empty icon="calcheck" title={tr('No booking brief yet')} />
  return (
    <div className="px-4 mt-4">
      <p className="text-[1.04rem]">{brief.intro}</p>
      <div className="card px-4 py-1 mt-3">
        <Fact label={tr('Who')}>{brief.party}</Fact>
        <Fact label={tr('Name')}>{brief.name}</Fact>
        <Fact label={tr('The dog question')}>{brief.dog}</Fact>
        <Fact label={tr('Table')}>{brief.table}</Fact>
        <Fact label={tr('Allergies')}>{brief.allergies}</Fact>
        <Fact label={tr('Rules')}>{brief.rules}</Fact>
      </div>
      {isAdmin(me) && <FriendLink />}
      <h2 className="font-bold text-[1.2rem] mt-6 mb-2">{tr('Tables')} <span className="num text-ink2 font-semibold">{tasks.length}</span></h2>
      <ul className="space-y-2.5">
        {tasks.map((t) => (
          <li key={t.id}>
            <button type="button" className="press card w-full text-left p-3.5 flex items-center gap-3" onClick={() => setOpen(t.id)}>
              <span className="flex-1 min-w-0"><span className="block font-semibold">{t.book.title}</span><span className="block text-ink2 text-[0.94rem] num">{t.book.date ? shortDate(t.book.date) : ''}{t.book.time ? `, ${t.book.time}` : ''}{t.book.party ? tr(', for {0}', { 0: t.book.party }) : ''}</span></span>
              <StatusTag status={t.state?.status ?? t.book.status ?? 'tobook'} />
            </button>
          </li>
        ))}
      </ul>
      <h2 className="font-bold text-[1.2rem] mt-6 mb-2">{tr('What to say')}</h2>
      <div className="space-y-2.5">
        <CopyBlock label={tr('Phone, French')} text={brief.fr} lang="fr" />
        <CopyBlock label={tr('Phone, English')} text={brief.en} />
        <CopyBlock label={tr('WhatsApp or email, French')} text={brief.msgFr} lang="fr" />
        <CopyBlock label={tr('WhatsApp or email, English')} text={brief.msgEn} />
      </div>
      {cur && <TaskSheet id={cur.id} book={cur.book} onClose={() => setOpen(null)} brief={brief} />}
    </div>
  )
}

/** The link for the friend who books tables: restaurant tasks only, no chat and no money. */
export function FriendLink() {
  const [code, setCode] = useState(() => localStorage.getItem('bozel-friend-code') ?? '')
  const [busy, setBusy] = useState(false)
  const url = code ? `${location.origin}/join/${code}${slotSuffix()}` : ''
  const make = async () => {
    setBusy(true)
    try {
      const list = await api.invites(token())
      const have = list.find((i) => i.role === 'friend' && !i.revoked && (i.max == null || i.uses < i.max))
      const c = have?.code ?? (await api.inviteCreate(token(), 'friend', tr('Booking friend'), 3)).code
      localStorage.setItem('bozel-friend-code', c)
      setCode(c)
    } catch { toast(tr('No signal. Try again when you have some.'), 'warn') }
    setBusy(false)
  }
  return (
    <div className="card p-4 mt-4" data-testid="friend-link">
      <p className="font-bold">{tr('Friend booking page')}</p>
      <p className="text-ink2 text-[0.96rem] mt-0.5">{tr('A separate link for the friend who books the tables. It shows the restaurant tasks only: no family chat, no money, no schedule.')}</p>
      {url
        ? <><p className="mt-2 select-all break-all num text-[0.96rem]" data-testid="friend-url">{url}</p><div className="flex gap-2 mt-3"><button type="button" className="btn btn-pine press flex-1" onClick={() => void copyText(url, tr('Friend link copied.'))}><Icon name="copy" size={18} />{tr('Copy link')}</button><a className="btn btn-soft press" href={`https://wa.me/?text=${encodeURIComponent(`Could you help book our tables? Everything is here: ${url}`)}`} target="_blank" rel="noreferrer noopener"><Icon name="chat" size={18} />{tr('WhatsApp')}</a></div></>
        : <button type="button" className="btn btn-soft press mt-3" onClick={make} disabled={busy} data-testid="friend-make"><Icon name="link" size={18} />{busy ? tr('Getting the link') : tr('Show the friend link')}</button>}
    </div>
  )
}

export function HiddenNote({ n, prefix }: { n: number; prefix: string }) {
  if (!n) return null
  return (
    <p className="px-4 mt-3 text-ink2">
      {tr('Hidden on this phone: {0}.', { 0: n })}{' '}
      <button type="button" className="underline font-semibold min-h-[2.75rem]" onClick={() => showIdeas(prefix)} data-testid="ideas-show">{tr('Show them again')}</button>
    </p>
  )
}
