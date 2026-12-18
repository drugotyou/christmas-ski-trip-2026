import type { Day } from '../sync/types'
import { remindersFor } from './reminders'
import { sortBlocks } from './timeline'
import { hm, pad, parisToUtc } from './time'
import { tr } from '../i18n'

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const stamp = (d: Date) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`

function fold(line: string): string {
  const enc = new TextEncoder()
  if (enc.encode(line).length <= 74) return line
  const out: string[] = []
  let cur = ''
  for (const ch of line) {
    if (enc.encode(cur + ch).length > 73) { out.push(cur); cur = ' ' + ch } else cur += ch
  }
  out.push(cur)
  return out.join('\r\n')
}

/** Calendar file for one or more days. Alarms are included so the phone reminds you with no signal. */
export function buildIcs(days: Day[], calName: string, now = new Date()): string {
  const L: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', tr('PRODID:-//Bozel Family Plan//EN'), 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${esc(calName)}`]
  for (const day of days) {
    const rems = remindersFor(day)
    for (const b of sortBlocks(day.blocks)) {
      if (b.label) continue
      const start = parisToUtc(day.date, b.start)
      const end = parisToUtc(day.date, b.start + Math.max(b.dur, 15))
      L.push('BEGIN:VEVENT', `UID:${day.date}-${b.id}@bozel-family-plan`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(b.title)}`)
      const desc = [b.detail, b.who ? tr('Who: {0}', { 0: b.who }) : '', b.travel?.min ? tr('Travel: about {0} min', { 0: b.travel.min }) : ''].filter(Boolean).join('\n')
      if (desc) L.push(`DESCRIPTION:${esc(desc)}`)
      for (const r of rems.filter((x) => x.blockId === b.id && x.at <= b.start)) {
        L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(r.title)}`, `TRIGGER:-PT${Math.max(0, b.start - r.at)}M`, 'END:VALARM')
      }
      L.push('END:VEVENT')
    }
    if (day.lastLift != null) {
      const at = parisToUtc(day.date, day.lastLift)
      L.push('BEGIN:VEVENT', `UID:${day.date}-lastlift@bozel-family-plan`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(new Date(at.getTime() + 5 * 60000))}`,
        `SUMMARY:${esc(tr('Last lift {0}', { 0: hm(day.lastLift) }))}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', tr('DESCRIPTION:Last lift in 30 minutes'), 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT')
    }
  }
  L.push('END:VCALENDAR')
  return L.map(fold).join('\r\n') + '\r\n'
}
