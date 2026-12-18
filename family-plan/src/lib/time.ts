import { tr } from '../i18n'
// Time helpers. The trip runs on French time whatever the phone is set to.
export const TZ = 'Europe/Paris'

export const pad = (n: number) => String(n).padStart(2, '0')

/** 750 -> "12:30". Times past midnight wrap. */
export function hm(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
}

/** "12:30" -> 750 */
export function toMin(s: string): number {
  const [h, m] = s.split(':').map(Number)
  return h * 60 + (m || 0)
}

export function dur(min: number): string {
  if (min < 60) return tr('{0} min', { 0: min })
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} h ${pad(m)}` : `${h} h`
}

export function parisNow(d = new Date()): { date: string; min: number } {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d)
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '00'
  return { date: `${g('year')}-${g('month')}-${g('day')}`, min: Number(g('hour')) * 60 + Number(g('minute')) }
}

const DAYS = [tr('Sunday'), tr('Monday'), tr('Tuesday'), tr('Wednesday'), tr('Thursday'), tr('Friday'), tr('Saturday')]
const MONTHS = [tr('January'), tr('February'), tr('March'), tr('April'), tr('May'), tr('June'), tr('July'), tr('August'), tr('September'), tr('October'), tr('November'), tr('December')]

function parts(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return { y, m, d, wd }
}
export const dayName = (date: string) => DAYS[parts(date).wd]
export const dayShort = (date: string) => DAYS[parts(date).wd].slice(0, 3)
export const dayNum = (date: string) => parts(date).d
export const longDate = (date: string) => { const p = parts(date); return `${DAYS[p.wd]} ${p.d} ${MONTHS[p.m - 1]}` }
export const shortDate = (date: string) => { const p = parts(date); return `${DAYS[p.wd].slice(0, 3)} ${p.d} ${MONTHS[p.m - 1].slice(0, 3)}` }

export function addDays(date: string, n: number): string {
  const { y, m, d } = parts(date)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}
export function daysBetween(a: string, b: string): number {
  const pa = parts(a), pb = parts(b)
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000)
}

/** UTC instant for a local French date and minute of day (CET in December, CEST handled by probing). */
export function parisToUtc(date: string, min: number): Date {
  const { y, m, d } = parts(date)
  let guess = Date.UTC(y, m - 1, d, 0, min)
  for (let i = 0; i < 3; i++) {
    const p = parisNow(new Date(guess))
    const diff = daysBetween(p.date, date) * 1440 + (min - p.min)
    if (diff === 0) break
    guess += diff * 60000
  }
  return new Date(guess)
}

export function ago(iso?: string): string {
  if (!iso) return ''
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return tr('just now')
  if (s < 3600) return tr('{0} min ago', { 0: Math.floor(s / 60) })
  if (s < 86400) return tr('{0} h ago', { 0: Math.floor(s / 3600) })
  return tr('{0} d ago', { 0: Math.floor(s / 86400) })
}
export function clock(iso?: string): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
}
