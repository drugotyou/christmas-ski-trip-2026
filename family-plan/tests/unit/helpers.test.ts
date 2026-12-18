import { describe, expect, it } from 'vitest'
import { buildIcs } from '../../src/lib/ics'
import { budgetTotals, eur, settleUp } from '../../src/lib/money'
import { remindersFor } from '../../src/lib/reminders'
import { dayText, whatsappUrl } from '../../src/lib/share'
import { addDays, daysBetween, dur, hm, longDate, parisNow, parisToUtc, shortDate, toMin } from '../../src/lib/time'
import { moveBlock } from '../../src/lib/timeline'
import { canWrite } from '../../src/sync/permissions'
import type { Cost, Day, Expense } from '../../src/sync/types'
import { demoSeed, DEMO_DAY_1 } from '../fixtures/demo-seed'

const day = (): Day => structuredClone(demoSeed().find((d) => d.id === `day:${DEMO_DAY_1}`)!.data)

describe('time', () => {
  it('formats and parses clock times', () => {
    expect(hm(750)).toBe('12:30')
    expect(hm(1470)).toBe('00:30')
    expect(toMin('19:05')).toBe(1145)
    expect(dur(45)).toBe('45 min')
    expect(dur(120)).toBe('2 h')
    expect(dur(95)).toBe('1 h 35')
  })
  it('names dates without depending on the phone time zone', () => {
    expect(longDate('2026-12-24')).toBe('Thursday 24 December')
    expect(shortDate('2026-12-19')).toBe('Sat 19 Dec')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2026-12-19', '2026-12-26')).toBe(7)
  })
  it('runs on French time', () => {
    expect(parisToUtc('2026-12-20', 12 * 60).toISOString()).toBe('2026-12-20T11:00:00.000Z')
    expect(parisToUtc('2026-07-01', 12 * 60).toISOString()).toBe('2026-07-01T10:00:00.000Z')
    expect(parisNow(new Date('2026-12-20T23:30:00Z'))).toEqual({ date: '2026-12-21', min: 30 })
  })
})

describe('reminders', () => {
  it('covers leaving, the lesson, lunch, dinner and the dog walk', () => {
    const r = remindersFor(day())
    const titles = r.map((x) => x.title)
    expect(titles).toContain('Aston walk')
    expect(titles).toContain('Leave the house in 10 minutes')
    expect(titles).toContain('Mum lesson at 12:00')
    expect(titles).toContain('Lunch at 13:00')
    expect(titles).toContain('Leave for dinner at 19:20')
    expect(r.find((x) => x.title.startsWith('Mum lesson'))!.at).toBe(11 * 60 + 30)
    expect(r.map((x) => x.at)).toEqual([...r.map((x) => x.at)].sort((a, b) => a - b))
  })
  it('follows the timeline when it moves', () => {
    const d = day()
    const moved = { ...d, blocks: moveBlock(d.blocks, 'a-drive', 9 * 60) }
    expect(remindersFor(moved).find((x) => x.title.startsWith('Leave the house'))!.at).toBe(8 * 60 + 50)
  })
  it('adds a last lift reminder only once the family has entered it', () => {
    expect(remindersFor(day()).some((x) => x.title.startsWith('Last lift'))).toBe(false)
    const r = remindersFor({ ...day(), lastLift: 16 * 60 + 30 }).find((x) => x.title.startsWith('Last lift'))!
    expect(r.at).toBe(16 * 60)
    expect(r.title).toBe('Last lift at 16:30')
  })
})

describe('calendar export', () => {
  const ics = buildIcs([{ ...day(), lastLift: 16 * 60 + 30 }], 'Demo, week; one', new Date('2026-12-18T10:00:00Z'))
  it('is a valid calendar with one event per block in UTC', () => {
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0')).toBe(true)
    expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true)
    expect(ics.match(/BEGIN:VEVENT/g)!.length).toBe(day().blocks.length + 1)
    expect(ics.match(/BEGIN:VEVENT/g)!.length).toBe(ics.match(/END:VEVENT/g)!.length)
    expect(ics).toContain('DTSTART:20261220T110000Z')
    expect(ics).toContain('X-WR-CALNAME:Demo\\, week\\; one')
  })
  it('carries the reminders as alarms', () => {
    expect(ics).toContain('TRIGGER:-PT30M')
    expect(ics).toContain('DESCRIPTION:Mum lesson at 12:00')
    expect(ics).toContain('SUMMARY:Last lift 16:30')
  })
  it('folds long lines to 75 bytes', () => {
    const enc = new TextEncoder()
    for (const line of ics.split('\r\n')) expect(enc.encode(line).length).toBeLessThanOrEqual(75)
  })
})

describe('sharing text', () => {
  it('writes a WhatsApp style day plan', () => {
    const t = dayText({ ...day(), lastLift: 990 })
    expect(t.split('\n')[0]).toBe('*Sunday 20 December*')
    expect(t).toContain('13:00  Lunch: Chalet du Lac, Pineville (Skiers)')
    expect(t).toContain('Last lift: 16:30')
    expect(t).not.toMatch(/[\u2013\u2014]/)
    expect(whatsappUrl('a b&c')).toBe('https://wa.me/?text=a%20b%26c')
  })
})

describe('money', () => {
  const costs: Cost[] = [
    { label: 'Chalet', cat: 'house', amount: 1000, status: 'paid' },
    { label: 'Passes', cat: 'passes', amount: 600, status: 'topay' },
    { label: 'Dinner', cat: 'dinners', amount: 200, status: 'topay', money: true, optional: true },
    { label: 'Deposit', cat: 'house', amount: 290, status: 'tbc' },
    { label: 'Fuel', cat: 'fuel', amount: null, status: 'tbc' },
  ]
  it('keeps money that has not landed apart, and never guesses', () => {
    expect(budgetTotals(costs, false)).toMatchObject({ paid: 1000, toPay: 600, waiting: 200, tbc: 290, unknown: 1 })
    expect(budgetTotals(costs, true)).toMatchObject({ paid: 1000, toPay: 800, waiting: 0, tbc: 290, unknown: 1 })
  })
  it('splits shared costs and settles with as few payments as possible', () => {
    const e = (label: string, amount: number, paidBy: string, split: string[]): Expense => ({ label, amount, paidBy, split, by: 'x', at: '' })
    const { balance, transfers } = settleUp([e('Food', 120, 'dru', ['dru', 'sister', 'mum']), e('Fuel', 60, 'sister', ['dru', 'sister', 'mum']), e('Hot chocolate', 9, 'mum', ['dru', 'sister', 'brother'])])
    expect(balance).toEqual({ dru: 57, sister: -3, mum: -51, brother: -3 })
    expect(transfers).toEqual([{ from: 'mum', to: 'dru', amount: 51 }, { from: 'sister', to: 'dru', amount: 3 }, { from: 'brother', to: 'dru', amount: 3 }])
    expect(Object.values(balance).reduce((s, v) => s + v, 0)).toBeCloseTo(0)
    expect(settleUp([]).transfers).toEqual([])
  })
  it('formats euros', () => {
    expect(eur(1234.56)).toBe('€1,234.56')
    expect(eur(230)).toBe('€230')
  })
})

describe('who may change what', () => {
  const admin = { id: 'a', role: 'admin' as const }
  const fam = { id: 'f', role: 'family' as const }
  const friend = { id: 'x', role: 'friend' as const }
  it('admin may change the plan, nobody may forge a member', () => {
    expect(canWrite(admin, 'day:2026-12-20', 'day', {})).toBeNull()
    expect(canWrite(admin, 'member:1', 'member', {})).toBe('server_only')
    expect(canWrite(admin, 'day:1', 'tick', {})).toBe('bad_id')
  })
  it('family may tick, vote, comment, suggest and chat, but not edit times or delete', () => {
    expect(canWrite(fam, 'tick:b1', 'tick', { done: true })).toBeNull()
    expect(canWrite(fam, 'ptick:mum:helmet', 'ptick', {})).toBeNull()
    expect(canWrite(fam, 'drv:2026-12-20', 'drv', {})).toBeNull()
    expect(canWrite(fam, 'bstate:lunch-20', 'bstate', {})).toBeNull()
    expect(canWrite(fam, 'vote:rest:x:f', 'vote', { v: 1 })).toBeNull()
    expect(canWrite(fam, 'vote:rest:x:a', 'vote', { v: 1 })).toBe('not_yours')
    expect(canWrite(fam, 'status:f', 'status', {})).toBeNull()
    expect(canWrite(fam, 'status:a', 'status', {})).toBe('not_yours')
    expect(canWrite(fam, 'msg:1', 'msg', { by: 'f' })).toBeNull()
    expect(canWrite(fam, 'msg:1', 'msg', { by: 'a' })).toBe('not_yours')
    expect(canWrite(fam, 'msg:1', 'msg', { by: 'f' }, { id: 'msg:1', kind: 'msg', data: { by: 'a' } })).toBe('not_yours')
    expect(canWrite(fam, 'sugg:1', 'sugg', { by: 'f' })).toBeNull()
    expect(canWrite(fam, 'exp:1', 'exp', { by: 'f' })).toBeNull()
    expect(canWrite(fam, 'day:2026-12-20', 'day', {})).toBe('admin_only')
    expect(canWrite(fam, 'trip', 'trip', {})).toBe('admin_only')
    expect(canWrite(fam, 'pin:1', 'pin', {})).toBe('admin_only')
    expect(canWrite(fam, 'approve:2026-12-20', 'approve', {})).toBe('admin_only')
  })
  it('the booking friend may only update tasks shared with them', () => {
    const visible = (id: string) => id === 'book:lunch-20'
    expect(canWrite(friend, 'bstate:lunch-20', 'bstate', {}, null, visible)).toBeNull()
    expect(canWrite(friend, 'bstate:passes', 'bstate', {}, null, visible)).toBe('not_visible')
    expect(canWrite(friend, 'msg:1', 'msg', { by: 'x' }, null, visible)).toBe('read_only')
    expect(canWrite(friend, 'tick:b', 'tick', {}, null, visible)).toBe('read_only')
  })
})
