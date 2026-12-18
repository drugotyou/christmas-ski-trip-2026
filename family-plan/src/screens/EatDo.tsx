import { useMemo, useState } from 'react'
import { useSearch } from 'wouter'
import { tr } from '../i18n'
import { Chip, PageHead } from '../ui/kit'
import { Do } from './Do'
import { Eat } from './Eat'

type Kind = 'lunch' | 'dinner' | 'apres' | 'spa' | 'activity'

/** One feed for everything to choose: tables, après, spa and activities. One row of chips picks the kind. */
export function EatDo() {
  const search = useSearch()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const [kind, setKind] = useState<Kind>(() => (q.get('kind') as Kind) || (q.get('pick') ? 'lunch' : 'lunch'))
  const kinds: { k: Kind; t: string }[] = [
    { k: 'lunch', t: tr('Lunch') }, { k: 'dinner', t: tr('Dinner') }, { k: 'apres', t: tr('Après') }, { k: 'spa', t: tr('Spa') }, { k: 'activity', t: tr('Activity') },
  ]
  const picking = !!q.get('pick')
  return (
    <div data-testid="eatdo">
      <PageHead title={tr('Eat and Do')} photo="bozel" />
      {!picking && (
        <div className="hscroll noscroll mt-3" role="group" aria-label={tr('Kind')}>
          {kinds.map((x) => <span key={x.k} data-testid={`kind-${x.k}`}><Chip on={kind === x.k} onClick={() => setKind(x.k)}>{x.t}</Chip></span>)}
        </div>
      )}
      {picking ? <Eat embed={undefined} /> : kind === 'lunch' || kind === 'dinner' ? <Eat embed={kind} key={kind} /> : <Do embed={kind} key={kind} />}
    </div>
  )
}
