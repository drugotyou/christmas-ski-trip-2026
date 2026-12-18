import type { Block, Day } from '../sync/types'
import { leaveAt, sortBlocks } from './timeline'
import { hm } from './time'
import { tr } from '../i18n'

export interface Reminder { key: string; at: number; title: string; body: string; blockId: string }

/** Reminders for a day, worked out from the live timeline, so they move when the plan moves. */
export function remindersFor(day: Pick<Day, 'date' | 'blocks' | 'lastLift'>): Reminder[] {
  const out: Reminder[] = []
  const add = (b: Block, at: number, title: string, body: string, tag: string) =>
    out.push({ key: `${day.date}:${b.id}:${tag}:${at}`, at, title, body, blockId: b.id })
  for (const b of sortBlocks(day.blocks)) {
    const tags = b.tags ?? []
    if (tags.includes('aston')) add(b, b.start, tr('Aston walk'), `${hm(b.start)}: ${b.title}`, 'aston')
    if (tags.includes('checkout')) add(b, b.start - 30, tr('Checkout in 30 minutes'), b.detail ?? b.title, 'checkout')
    if (b.type === 'drive' && tags.includes('leave')) add(b, b.start - 10, tr('Leave the house in 10 minutes'), `${hm(b.start)}: ${b.title}`, 'leave')
    if (b.type === 'lesson') add(b, b.start - 30, tr('Mum lesson at {0}', { 0: hm(b.start) }), b.detail ?? tr('Be at the meeting point 10 minutes early.'), 'lesson')
    if (b.type === 'lunch' && b.restId) add(b, b.start - 20, tr('Lunch at {0}', { 0: hm(b.start) }), b.title, 'lunch')
    if (b.type === 'dinner' && b.travel?.min) add(b, leaveAt(b) - 15, tr('Leave for dinner at {0}', { 0: hm(leaveAt(b)) }), tr('{0}. Table at {1}.', { 0: b.title, 1: hm(b.start) }), 'dinner')
    else if (b.type === 'dinner') add(b, b.start - 15, tr('Dinner at {0}', { 0: hm(b.start) }), b.title, 'dinner')
  }
  if (day.lastLift != null) {
    const lifty = sortBlocks(day.blocks).filter((b) => b.tags?.includes('lift'))
    const last = lifty[lifty.length - 1]
    if (last) add(last, day.lastLift - 30, tr('Last lift at {0}', { 0: hm(day.lastLift) }), tr('Start heading back now. Never ski after drinking.'), 'lastlift')
  }
  return out.sort((a, b) => a.at - b.at)
}
