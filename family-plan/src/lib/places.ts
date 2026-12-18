import { sortBlocks } from './timeline'
import type { Day } from '../sync/types'

// Approximate positions of the places this trip uses. Enough for a sketch of the day's route, not for navigation.
const PLACES: { re: RegExp; name: string; lat: number; lon: number }[] = [
  { re: /malpensa/i, name: 'Malpensa', lat: 45.63, lon: 8.723 },
  { re: /voghera/i, name: 'Voghera', lat: 44.993, lon: 9.009 },
  { re: /folie douce m[ée]ribel|saulire/i, name: 'Saulire', lat: 45.387, lon: 6.598 },
  { re: /val thorens/i, name: 'Val Thorens', lat: 45.298, lon: 6.58 },
  { re: /altiport|rond point|blanchot|clos bernard/i, name: 'Méribel Altiport', lat: 45.408, lon: 6.58 },
  { re: /m[ée]ribel/i, name: 'Méribel', lat: 45.397, lon: 6.566 },
  { re: /la tania/i, name: 'La Tania', lat: 45.432, lon: 6.596 },
  { re: /aquamotion/i, name: 'Aquamotion', lat: 45.424, lon: 6.64 },
  { re: /moriond|1650/i, name: 'Moriond', lat: 45.414, lon: 6.651 },
  { re: /1850|tremplin/i, name: 'Courchevel 1850', lat: 45.415, lon: 6.634 },
  { re: /le praz/i, name: 'Le Praz', lat: 45.432, lon: 6.622 },
  { re: /courchevel village|1550|caveau/i, name: 'Courchevel Village', lat: 45.427, lon: 6.631 },
  { re: /courchevel/i, name: 'Courchevel 1850', lat: 45.415, lon: 6.634 },
  { re: /bozel|huttopia|chalet/i, name: 'Bozel', lat: 45.443, lon: 6.648 },
]

export type Stop = { name: string; lat: number; lon: number }

/** The places a day passes through, in order, read from the step titles and the chosen tables and activities. */
export function dayStops(day: Pick<Day, 'blocks'>, villages: Map<string, string>): Stop[] {
  const find = (text: string) => {
    const hits: { i: number; p: Stop }[] = []
    let rest = text
    for (const p of PLACES) {
      const m = p.re.exec(rest)
      if (!m) continue
      hits.push({ i: m.index, p })
      rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length)
    }
    return hits.sort((a, c) => a.i - c.i)
  }
  const out: Stop[] = []
  for (const b of sortBlocks(day.blocks)) {
    if (b.tags?.includes('optional')) continue
    const linked = (b.restId && villages.get(b.restId)) || (b.actId && villages.get(b.actId)) || ''
    const inTitle = find(b.title)
    let found: Stop[]
    if (linked && find(linked).length) found = [find(linked)[0].p]
    else if (b.type === 'drive' && inTitle.length >= 2 && !/\b(o|or|oppure)\b/i.test(b.title.slice(inTitle[0].i, inTitle[1].i))) found = [inTitle[0].p, inTitle[1].p]
    else if (inTitle.length) found = [inTitle[0].p]
    else found = b.type === 'home' && (!out.length || out[out.length - 1].name !== 'Voghera') ? [PLACES[PLACES.length - 1]] : []
    for (const p of found) if (out[out.length - 1]?.name !== p.name) out.push(p)
  }
  // Each place once, in the order the day first reaches it.
  return [...new Map(out.map((s) => [s.name, s])).values()]
}
