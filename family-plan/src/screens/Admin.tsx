import { Link, useLocation } from 'wouter'
import { tr } from '../i18n'
import { focusDate, useDays, useNow } from '../lib/select'
import { isAdmin } from '../sync/permissions'
import { useMe } from '../sync/store'
import { Icon, PageHead } from '../ui/kit'
import { ConflictsCard, LastLiftRow, SuggestionsCard } from './DayParts'

/** Everything for planning lives here, away from the family's home screen. */
export function Admin() {
  const [, go] = useLocation()
  const me = useMe()
  const days = useDays()
  const now = useNow()
  const day = days.find((d) => d.date === focusDate(days, now.date))
  const links = [
    { to: '/eat-all', label: tr('All restaurants'), sub: tr('The full list, ideas included') },
    { to: '/do', label: tr('All activities'), sub: tr('The full list, ideas included') },
    { to: '/family', label: tr('People and invites'), sub: tr('Status, sober driver, codes') },
    { to: '/book', label: tr('Book'), sub: tr('Every call and click, with who does it and by when') },
    { to: '/money', label: tr('Money'), sub: tr('Budget, who paid, settle up') },
    { to: '/advisor', label: tr('Advisor'), sub: tr('Daily advice, replans, what to cut') },
    { to: '/move', label: tr('Move'), sub: tr('Parking, lifts, buses, taxis') },
    { to: '/dress', label: tr('Dress'), sub: tr('What to wear, person by person') },
    { to: '/packing', label: tr('Packing'), sub: tr('One list each') },
    { to: '/settings', label: tr('Settings'), sub: tr('Language, screen, reminders, reset') },
  ]
  if (!isAdmin(me)) return <div><PageHead title={tr('Admin')} back={() => go('/')} /><p className="px-4 text-ink2">{tr('Only Dru can open this.')}</p></div>
  return (
    <div data-testid="admin">
      <PageHead title={tr('Admin')} back={() => go('/')} />
      <div className="space-y-3.5 mt-2">
        {day && <ConflictsCard day={day} editable />}
        <SuggestionsCard />
        {day && <LastLiftRow day={day} />}
        <ul className="mx-4 card divide-y divide-line">
          {links.map((l) => (
            <li key={l.to}>
              <Link href={l.to} className="press flex items-center gap-3 px-4 py-4" data-testid={`admin-${l.to.slice(1)}`}>
                <span className="flex-1 min-w-0"><span className="block font-bold text-[1.15rem]">{l.label}</span><span className="block text-ink2">{l.sub}</span></span>
                <Icon name="right" className="text-ink2 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
