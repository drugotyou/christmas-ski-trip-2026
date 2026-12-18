import { useEffect, useMemo, useState } from 'react'
import { getData, getDoc, listDocs, me, put, remove, uid, useDoc, useDocs, useMe } from '../sync/store'
import type { Act, Book, BookStatus, Day, Doc, Guide, Person, Rest, Trip } from '../sync/types'
import { parisNow } from './time'
import { tr } from '../i18n'

export const useTrip = () => useDoc<Trip>('trip')?.data

export function useDays(): Day[] {
  const docs = useDocs<Day>('day')
  return useMemo(() => docs.map((d) => d.data).sort((a, b) => a.date.localeCompare(b.date)), [docs])
}
export const useDay = (date?: string) => useDoc<Day>(date ? `day:${date}` : undefined)?.data
export const getDay = (date: string) => getData<Day>(`day:${date}`)

export function saveDay(day: Day) { put(`day:${day.date}`, day) }
export function updateDay(date: string, fn: (d: Day) => Day) {
  const cur = getDay(date)
  if (cur) saveDay(fn(cur))
}

export interface PersonK extends Person { key: string }
export function usePeople(): PersonK[] {
  const docs = useDocs<Person>('person')
  return useMemo(() => docs.map((d) => ({ ...d.data, key: d.id.slice(7) })).sort((a, b) => a.order - b.order), [docs])
}

export interface MemberK { id: string; name: string; color: string; role: string; person: string | null; joined?: string }
export function useMembers(): MemberK[] {
  const docs = useDocs<Omit<MemberK, 'id'>>('member')
  return useMemo(() => docs.map((d) => ({ ...d.data, id: d.id.slice(7) })).sort((a, b) => (a.joined ?? '').localeCompare(b.joined ?? '')), [docs])
}
export function memberName(id?: string | null): string {
  if (!id) return tr('Someone')
  if (id === me()?.id) return tr('You')
  return getData<MemberK>(`member:${id}`)?.name ?? tr('Someone')
}
export function memberColor(id?: string | null): string {
  return (id && getData<MemberK>(`member:${id}`)?.color) || '#51616f'
}

/** A clock that ticks every half minute, in French time. */
export function useNow(): { date: string; min: number } {
  const [now, setNow] = useState(() => parisNow())
  useEffect(() => {
    const t = setInterval(() => setNow((p) => { const n = parisNow(); return n.date === p.date && n.min === p.min ? p : n }), 20000)
    return () => clearInterval(t)
  }, [])
  return now
}

/** The day to show as "today": the real date during the trip, otherwise the first or last day. */
export function focusDate(days: Day[], today: string): string | undefined {
  if (!days.length) return undefined
  if (today < days[0].date) return days[0].date
  if (today > days[days.length - 1].date) return days[days.length - 1].date
  return days.find((d) => d.date === today)?.date ?? days[0].date
}

// ---------- ticks ----------
export interface Tick { done: boolean; by: string; at: string }
export const useTick = (blockId: string) => useDoc<Tick>(`tick:${blockId}`)?.data
export function setTick(blockId: string, done: boolean) {
  put<Tick>(`tick:${blockId}`, { done, by: me()?.id ?? '', at: new Date().toISOString() })
}

// ---------- votes and comments ----------
export function useVotes(target: string): { up: number; down: number; mine: number; voters: Doc<{ v: number }>[] } {
  const docs = useDocs<{ v: number }>('vote')
  const meId = useMe()?.id
  return useMemo(() => {
    const pre = `vote:${target}:`
    const voters = docs.filter((d) => d.id.startsWith(pre) && d.data.v)
    return {
      up: voters.filter((d) => d.data.v > 0).length,
      down: voters.filter((d) => d.data.v < 0).length,
      mine: voters.find((d) => d.id === pre + meId)?.data.v ?? 0,
      voters,
    }
  }, [docs, target, meId])
}
export function castVote(target: string, v: number) {
  const id = `vote:${target}:${me()?.id}`
  const cur = getData<{ v: number }>(id)?.v ?? 0
  put(id, { v: cur === v ? 0 : v })
}

export interface Comment { target: string; body: string; by: string; at: string }
export function useComments(target: string): Doc<Comment>[] {
  const docs = useDocs<Comment>('cmt')
  return useMemo(() => docs.filter((d) => d.data.target === target).sort((a, b) => a.data.at.localeCompare(b.data.at)), [docs, target])
}
export function addComment(target: string, body: string) {
  const text = body.trim()
  if (text) put<Comment>(`cmt:${uid()}`, { target, body: text.slice(0, 600), by: me()?.id ?? '', at: new Date().toISOString() })
}
export const deleteDoc = (id: string) => remove(id)

// ---------- bookings ----------
export interface BState { status: BookStatus; note?: string; who?: string; by: string; at: string }
export function bookStatusOf(id: string, book?: Book): BookStatus {
  return getData<BState>(`bstate:${id}`)?.status ?? book?.status ?? 'tobook'
}
export function setBookState(id: string, part: Partial<BState>) {
  const cur = getData<BState>(`bstate:${id}`)
  const book = getData<Book>(`book:${id}`)
  put<BState>(`bstate:${id}`, { status: cur?.status ?? book?.status ?? 'tobook', note: cur?.note, who: cur?.who, ...part, by: me()?.id ?? '', at: new Date().toISOString() })
}
export function useBookings(): { id: string; book: Book; state?: BState }[] {
  const books = useDocs<Book>('book')
  const states = useDocs<BState>('bstate')
  return useMemo(() => {
    const st = new Map(states.map((s) => [s.id.slice(7), s.data]))
    return books.map((b) => ({ id: b.id.slice(5), book: b.data, state: st.get(b.id.slice(5)) }))
      .sort((a, b) => (a.book.deadline ?? a.book.date ?? '9').localeCompare(b.book.deadline ?? b.book.date ?? '9') || (a.book.date ?? '').localeCompare(b.book.date ?? '') || a.book.title.localeCompare(b.book.title))
  }, [books, states])
}

export const useRests = () => { const d = useDocs<Rest>('rest'); return useMemo(() => d.map((x) => ({ id: x.id, ...x.data })), [d]) }
export const useActs = () => { const d = useDocs<Act>('act'); return useMemo(() => d.map((x) => ({ id: x.id, ...x.data })), [d]) }
export function useGuides(type: string): (Guide & { id: string })[] {
  const d = useDocs<Guide>('guide')
  return useMemo(() => d.filter((x) => x.data.type === type).map((x) => ({ ...x.data, id: x.id }) as Guide & { id: string }).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)), [d, type])
}
export const restOf = (id?: string) => (id ? getDoc<Rest>(id)?.data : undefined)
export const actOf = (id?: string) => (id ? getDoc<Act>(id)?.data : undefined)
export const allDays = () => listDocs<Day>('day').map((d) => d.data).sort((a, b) => a.date.localeCompare(b.date))
