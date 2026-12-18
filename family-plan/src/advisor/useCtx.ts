import { useMemo } from 'react'
import { useBookings, useDays, usePeople, useTrip } from '../lib/select'
import { useDocs } from '../sync/store'
import type { Act, Cost, Guide, Rest } from '../sync/types'
import type { Ctx } from './engine'

/** Everything the advisor rules read, gathered from the synced store. */
export function useCtx(): Ctx {
  const trip = useTrip()
  const days = useDays()
  const rests = useDocs<Rest>('rest')
  const acts = useDocs<Act>('act')
  const guides = useDocs<Guide>('guide')
  const costs = useDocs<Cost>('cost')
  const books = useBookings()
  const people = usePeople()
  return useMemo(() => ({
    trip,
    days,
    rests: Object.fromEntries(rests.map((d) => [d.id, d.data])),
    acts: Object.fromEntries(acts.map((d) => [d.id, d.data])),
    guides: guides.map((d) => ({ ...d.data, id: d.id })),
    costs: costs.map((d) => ({ ...d.data, id: d.id })),
    books: books.map((b) => ({ id: b.id, book: b.book, status: b.state?.status ?? b.book.status ?? 'tobook' })),
    keys: { minor: people.find((p) => p.minor)?.key ?? 'brother', mum: people.find((p) => p.adult && !p.skier && !p.dog)?.key ?? 'mum' },
  }), [trip, days, rests, acts, guides, costs, books, people])
}
