import { useMemo } from 'react'
import { Link } from 'wouter'
import { astonAlone } from '../advisor/engine'
import { usePhoto } from '../lib/photos'
import { memberName, useBookings, useNow } from '../lib/select'
import { dur, hm } from '../lib/time'
import { useDocs, useMe } from '../sync/store'
import type { Day } from '../sync/types'
import { ArtTile } from '../ui/art'

/** A hello with the day's progress: a ring that fills as steps are ticked. */
export function Greeting({ day, mode }: { day: Day; mode: 'today' | 'before' | 'after' }) {
  const me = useMe()
  const now = useNow()
  const ticks = useDocs<{ done: boolean }>('tick')
  const done = useMemo(() => {
    const set = new Set(ticks.filter((t) => t.data.done).map((t) => t.id.slice(5)))
    return day.blocks.filter((b) => set.has(b.id)).length
  }, [ticks, day.blocks])
  const total = day.blocks.length
  const hello = now.min < 12 * 60 ? 'Good morning' : now.min < 18 * 60 ? 'Good afternoon' : 'Good evening'
  const r = 23
  const c = 2 * Math.PI * r
  const part = total ? done / total : 0
  const line = mode === 'before' ? `The first day is ready: ${total} steps.`
    : mode === 'after' ? 'The week is over. What a trip.'
      : total && done === total ? 'Everything is ticked. Lovely day.' : `${done} of ${total} done today`
  return (
    <div className="mx-4 flex items-center gap-3.5" data-testid="greeting">
      {mode === 'today' ? (
        <span className="relative grid place-items-center shrink-0" style={{ width: 58, height: 58 }} role="img" aria-label={`${done} of ${total} steps done`}>
          <svg width="58" height="58" viewBox="0 0 58 58" aria-hidden="true">
            <circle cx="29" cy="29" r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
            <circle cx="29" cy="29" r={r} fill="none" stroke="var(--pine)" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - part)} transform="rotate(-90 29 29)" style={{ transition: 'stroke-dashoffset 500ms cubic-bezier(0.2, 0, 0, 1)' }} />
          </svg>
          <span className="absolute num font-extrabold text-[1.05rem]">{done}</span>
        </span>
      ) : <ArtTile name="peak" size={58} tone="sky" />}
      <div className="min-w-0">
        <p className="serif text-[1.45rem] leading-tight">{hello}{me ? `, ${me.name}` : ''}</p>
        <p className="text-ink2 font-semibold">{line}</p>
      </div>
    </div>
  )
}

/** Four friendly tiles: the family's photos, Aston, what is left to book, and my packing. */
export function Bento({ day }: { day: Day }) {
  const me = useMe()
  const msgs = useDocs<{ photo?: string }>('msg')
  const shots = useMemo(() => msgs.filter((m) => m.data.photo).sort((a, b) => (b.rev ?? 0) - (a.rev ?? 0)), [msgs])
  const cover = usePhoto(shots[0]?.data.photo)

  const status = useDocs<{ text?: string }>('status')
  const withAston = status.find((s) => /aston/i.test(s.data.text ?? ''))
  const alone = useMemo(() => astonAlone(day), [day])
  const longAlone = !withAston && alone && alone.min >= 180

  const books = useBookings()
  const open = books.filter((b) => { const s = b.state?.status ?? b.book.status ?? 'tobook'; return s === 'tobook' || s === 'requested' })
  const forDay = open.filter((b) => b.book.date === day.date)

  const packs = useDocs<{ name: string; order: number; items: { id: string }[] }>('pack')
  const pticks = useDocs<{ done: boolean }>('ptick')
  const mine = packs.find((p) => p.id === `pack:${me?.person}`) ?? [...packs].sort((a, b) => a.data.order - b.data.order)[0]
  const packed = useMemo(() => {
    if (!mine) return 0
    const set = new Set(pticks.filter((t) => t.data.done).map((t) => t.id))
    return mine.data.items.filter((i) => set.has(`ptick:${mine.id.slice(5)}:${i.id}`)).length
  }, [mine, pticks])

  return (
    <div className="bento mx-4" data-testid="bento">
      <Link href="/family?seg=chat" className={`tile press ${cover ? 'tile-photo' : ''}`} data-tone="sky" data-testid="tile-moments">
        {cover && <><img src={cover} alt="" /><span className="scrim" /></>}
        <span className="tile-label">Moments</span>
        <span className="tile-sub mt-auto">{shots.length ? `${shots.length} ${shots.length === 1 ? 'photo' : 'photos'} from the family` : 'Add a photo'}</span>
        {!cover && <span className="tile-art"><ArtTile name="camera" size={62} tone="sky" /></span>}
      </Link>

      <Link href={`/advisor?day=${day.date}`} className="tile press" data-tone="wood" data-testid="tile-aston">
        <span className="tile-label">Aston</span>
        <span className="tile-value">{withAston ? `With ${memberName(withAston.id.slice(7))}` : longAlone ? `Alone ${dur(alone.min).replace(/ /g, '\u00a0')}` : 'With the family'}</span>
        <span className="tile-sub mt-auto">{longAlone ? `${hm(alone.from)} to ${hm(alone.to)}` : 'Walks are in the plan'}</span>
        <span className="tile-art"><ArtTile name="dog" size={62} tone="wood" /></span>
      </Link>

      <Link href="/book" className="tile press" data-tone="sun" data-testid="tile-book">
        <span className="tile-label">To book</span>
        <span className="tile-value num">{forDay.length || open.length || 'All set'}</span>
        <span className="tile-sub mt-auto">{forDay.length ? 'for this day' : open.length ? 'still open this week' : 'Nothing left to book'}</span>
        <span className="tile-art"><ArtTile name="ticket" size={62} tone="sun" /></span>
      </Link>

      {mine && (
        <Link href="/packing" className="tile press" data-tone="pine" data-testid="tile-packing">
          <span className="tile-label">Packing</span>
          <span className="tile-value num">{packed} of {mine.data.items.length}</span>
          <span className="tile-sub mt-auto">{mine.data.name}</span>
          <span className="tile-art"><ArtTile name="bag" size={62} tone="pine" /></span>
        </Link>
      )}
    </div>
  )
}

const FLAKES = Array.from({ length: 16 }, (_, i) => {
  const a = (i * 73) % 100, b = (i * 37 + 11) % 100
  return { x: `${a}%`, s: `${3 + (b % 4)}px`, o: 0.45 + (a % 5) * 0.1, d: `${9 + (b % 9)}s`, w: `-${(a * 0.17).toFixed(1)}s`, dx: `${(b % 7) - 3}rem` }
})

/** Light snowfall for the photo at the top of Today. It is hidden for people who ask for less motion. */
export function Snow() {
  return (
    <div className="snow" aria-hidden="true">
      {FLAKES.map((f, i) => <i key={i} style={{ '--x': f.x, '--s': f.s, '--o': f.o, '--d': f.d, '--w': f.w, '--dx': f.dx } as React.CSSProperties} />)}
    </div>
  )
}
