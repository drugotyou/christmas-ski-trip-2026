import { useMemo, useState } from 'react'
import { Link, useSearch } from 'wouter'
import { priceText } from '../advisor/engine'
import { castVote, useActs, useBookings, useDays, useRests, useVotes } from '../lib/select'
import { longDate } from '../lib/time'
import { isAdmin } from '../sync/permissions'
import { useMe } from '../sync/store'
import type { BookStatus } from '../sync/types'
import { StatusTag } from '../ui/bits'
import { Chip, Empty, PageHead } from '../ui/kit'
import { tr } from '../i18n'
import { ActSheet } from './Do'
import { Eat, RestSheet } from './Eat'

type Filter = 'all' | 'lunch' | 'dinner' | 'booked'
const BOOKED: BookStatus[] = ['confirmed', 'paid']

/** The tables that are in the plan, and nothing else. Everything still being researched lives in Admin. */
export function EatDo() {
  const search = useSearch()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const me = useMe()
  const rests = useRests()
  const acts = useActs()
  const days = useDays()
  const books = useBookings()
  const [f, setF] = useState<Filter>('all')
  const [open, setOpen] = useState<string | null>(null)

  const rows = useMemo(() => books
    .filter((b) => b.book.restId && (b.book.cat === 'lunch' || b.book.cat === 'dinner'))
    .map((b) => ({ task: b, rest: rests.find((r) => r.id === b.book.restId), status: (b.state?.status ?? b.book.status ?? 'tobook') as BookStatus }))
    .filter((x) => x.rest)
    .sort((a, b) => `${a.task.book.date ?? '9'} ${a.task.book.time ?? ''}`.localeCompare(`${b.task.book.date ?? '9'} ${b.task.book.time ?? ''}`)), [books, rests])
  const shown = rows.filter((x) => (f === 'all' ? true : f === 'booked' ? BOOKED.includes(x.status) : x.task.book.cat === f))
  const planned = useMemo(() => new Set(days.flatMap((d) => d.blocks.map((b) => b.actId).filter(Boolean) as string[])), [days])
  const todo = acts.filter((a) => planned.has(a.id) || a.id === 'act:snowmobile').sort((a, b) => Number(planned.has(b.id)) - Number(planned.has(a.id)) || a.name.localeCompare(b.name))

  if (q.get('pick')) return <div data-testid="eatdo"><PageHead title={tr('Eat')} photo="bozel" /><Eat /></div>

  const rest = open?.startsWith('rest:') ? rests.find((r) => r.id === open) : undefined
  const act = open?.startsWith('act:') ? acts.find((a) => a.id === open) : undefined
  const filters: { k: Filter; t: string }[] = [{ k: 'all', t: tr('All') }, { k: 'lunch', t: tr('Lunch') }, { k: 'dinner', t: tr('Dinner') }, { k: 'booked', t: tr('Booked') }]
  return (
    <div data-testid="eatdo" className="pb-4">
      <PageHead title={tr('Where we eat')} sub={tr('The tables in the plan. Tap one for details.')} />
      <div className="hscroll noscroll mt-3" role="group" aria-label={tr('Kind')}>
        {filters.map((x) => <span key={x.k} data-testid={`kind-${x.k}`}><Chip on={f === x.k} onClick={() => setF(x.k)}>{x.t}</Chip></span>)}
      </div>
      <ul className="px-6 mt-6 space-y-4">
        {shown.map((x) => (
          <li key={x.task.id} className="card p-6" data-testid={`plan-${x.rest!.id.slice(5)}`}>
            <button type="button" className="press block w-full text-left" onClick={() => setOpen(x.rest!.id)}>
              <span className="block text-ink2 text-[0.875rem]">{x.task.book.date ? longDate(x.task.book.date) : ''}, {(x.task.book.cat === 'lunch' ? tr('Lunch') : tr('Dinner')).toLowerCase()}</span>
              <span className="flex items-center gap-3 mt-3 text-[1.375rem] num"><span>{x.task.book.time ?? ''}</span><i className="flex-1 h-px bg-line" /></span>
              <span className="flex justify-between gap-3 mt-1 text-ink2 text-[0.875rem]"><span className="min-w-0 truncate">{x.rest!.village}</span><span className="shrink-0 whitespace-nowrap"><StatusTag status={x.status} /></span></span>
              <span className="block text-[1.0625rem] font-medium mt-4">{x.rest!.name}</span>
              <span className="block text-ink2 text-[0.875rem] mt-0.5">{x.rest!.priceMin != null || x.rest!.priceMax != null ? priceText(x.rest!) : tr('Price: to confirm')}</span>
            </button>
            <YesNo target={x.rest!.id} />
          </li>
        ))}
      </ul>
      {shown.length === 0 && <Empty icon="eat" title={f === 'booked' ? tr('Nothing booked yet') : tr('Nothing matches')}>{f === 'booked' ? tr('Tables appear here once Dru marks them booked.') : tr('Take one filter off.')}</Empty>}

      {todo.length > 0 && f === 'all' && (
        <>
          <h2 className="serif px-6 mt-8">{tr('To do')}</h2>
          <ul className="px-6 mt-4 space-y-4">
            {todo.map((a) => (
              <li key={a.id} className={planned.has(a.id) ? 'card p-6' : 'idearow p-6'} data-testid={`todo-${a.id.slice(4)}`}>
                <button type="button" className="press flex w-full items-center gap-3 text-left" onClick={() => setOpen(a.id)}>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold text-[1.06rem] leading-snug">{a.name}</span>
                    <span className="block text-ink2 text-[0.94rem]">{a.village}</span>
                  </span>
                  <span className={`tag ${planned.has(a.id) ? 'tag-pine' : ''}`}>{planned.has(a.id) ? tr('In the plan') : tr('Idea')}</span>
                </button>
                <YesNo target={a.id} />
              </li>
            ))}
          </ul>
        </>
      )}
      {isAdmin(me) && <p className="px-6 mt-8"><Link href="/admin" className="underline font-semibold">{tr('All places and ideas are in Admin')}</Link></p>}
      {rest && <RestSheet r={rest} onClose={() => setOpen(null)} />}
      {act && <ActSheet a={act} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** A quiet vote: two words with their count, on one hairline. */
function YesNo({ target }: { target: string }) {
  const v = useVotes(target)
  return (
    <div className="flex items-center gap-6 mt-4 pt-2 border-t border-line" role="group" aria-label={tr('Vote')}>
      <button type="button" className={`press min-h-[3rem] ${v.mine > 0 ? 'text-pine font-semibold' : 'text-ink2'}`} aria-pressed={v.mine > 0} onClick={() => castVote(target, 1)} data-testid="vote-yes">{tr('Yes')} <span className="num">{v.up}</span></button>
      <button type="button" className={`press min-h-[3rem] ${v.mine < 0 ? 'text-ink font-semibold' : 'text-ink2'}`} aria-pressed={v.mine < 0} onClick={() => castVote(target, -1)} data-testid="vote-no">{tr('No')} <span className="num">{v.down}</span></button>
    </div>
  )
}
