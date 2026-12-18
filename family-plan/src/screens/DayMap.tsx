import { useMemo } from 'react'
import { useActs, useRests } from '../lib/select'
import { dayStops, type Stop } from '../lib/places'
import type { Day } from '../sync/types'
import { tr } from '../i18n'

export function DayMap({ day }: { day: Day }) {
  const rests = useRests()
  const acts = useActs()
  const villages = useMemo(() => new Map<string, string>([...rests, ...acts].map((x) => [x.id, `${x.name} ${x.village ?? ''}`])), [rests, acts])
  const stops = useMemo(() => dayStops(day, villages), [day, villages])
  const places = stops
  if (places.length < 2) return null

  const W = 340, H = 150, PAD = 22
  const k = Math.cos((places[0].lat * Math.PI) / 180)
  const xs = places.map((p) => p.lon * k), ys = places.map((p) => -p.lat)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const scale = Math.min((W - 2 * PAD) / Math.max(maxX - minX, 1e-6), (H - 2 * PAD) / Math.max(maxY - minY, 1e-6))
  const ox = (W - (maxX - minX) * scale) / 2, oy = (H - (maxY - minY) * scale) / 2
  const at = (p: Stop) => ({ x: ox + (p.lon * k - minX) * scale, y: oy + (-p.lat - minY) * scale })
  // Pins that land on top of each other are nudged apart so every number stays readable.
  const pts = places.map(at)
  for (let n = 0; n < 12; n++) for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const dx = pts[j].x - pts[i].x, dy = pts[j].y - pts[i].y, d = Math.hypot(dx, dy) || 0.01
    if (d >= 25) continue
    const push = (25 - d) / 2, ux = dx / d, uy = dy / d
    pts[i].x -= ux * push; pts[i].y -= uy * push; pts[j].x += ux * push; pts[j].y += uy * push
  }
  for (const q of pts) { q.x = Math.min(W - 13, Math.max(13, q.x)); q.y = Math.min(H - 13, Math.max(13, q.y)) }
  const path = pts.map((q, i) => { return `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}` }).join(' ')

  return (
    <section className="mx-4 card overflow-hidden" aria-label={tr('Route of the day')} data-testid="day-map">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" style={{ background: 'var(--surface2)' }} role="img" aria-label={places.map((p, i) => `${i + 1} ${p.name}`).join(', ')}>
        <path d={path} fill="none" stroke="var(--pine)" strokeWidth="2.5" strokeDasharray="1 7" strokeLinecap="round" strokeLinejoin="round" />
        {places.map((p, i) => {
          const q = pts[i]
          return (
            <g key={p.name}>
              <circle cx={q.x} cy={q.y} r="11" fill="var(--pine)" stroke="var(--surface)" strokeWidth="2.5" />
              <text x={q.x} y={q.y + 4.5} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="var(--onpine)">{i + 1}</text>
            </g>
          )
        })}
      </svg>
      <ol className="flex flex-wrap gap-x-3 gap-y-1 px-4 py-3">
        {places.map((p, i) => (
          <li key={p.name} className="flex items-center gap-1.5 font-semibold text-[0.98rem]">
            <span className="num grid place-items-center w-6 h-6 rounded-full bg-pine text-onpine text-[0.8rem] font-bold">{i + 1}</span>{p.name}
          </li>
        ))}
      </ol>
    </section>
  )
}
