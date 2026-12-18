import { useEffect, useMemo, useState } from 'react'
import { Link, Route, Switch, useLocation } from 'wouter'
import { buzz, toast } from './lib/bus'
import { startReminders } from './lib/notify'
import { focusDate, setTick, useDays, useNow, useTrip } from './lib/select'
import { applyTheme, setMode, THEME_LABEL, useThemeMode, type ThemeMode } from './lib/theme'
import { hm, shortDate } from './lib/time'
import { sortBlocks } from './lib/timeline'
import { suggest } from './lib/actions'
import { isAdmin } from './sync/permissions'
import { getData, pull, useApp, useDocs, useMe } from './sync/store'
import { Empty, Icon, Seg, Sheet, Toasts } from './ui/kit'
import { AddBlockSheet } from './screens/Timeline'
import { Join, Setup } from './screens/Join'
import { Friend } from './screens/Friend'
import { Today } from './screens/Today'
import { Ask } from './screens/Ask'
import { Days } from './screens/Days'
import { Admin } from './screens/Admin'
import { Eat } from './screens/Eat'
import { EatDo } from './screens/EatDo'
import { Do } from './screens/Do'
import { Family } from './screens/Family'
import { Money, BookPage } from './screens/Money'
import { Advisor } from './screens/Advisor'
import { Dress, Move, Packing } from './screens/Guides'
import { Settings } from './screens/Settings'
import { tr } from './i18n'

const TABS = [
  { to: '/', id: 'today', label: tr('Today'), icon: 'sun' },
  { to: '/days', id: 'days', label: tr('Days'), icon: 'days' },
  { to: '/eat', id: 'eat', label: tr('Eat'), icon: 'eat' },
  { to: '/family', id: 'family', label: tr('Family'), icon: 'family' },
]
const MORE = [
  { to: '/advisor', label: tr('Advisor'), icon: 'spark' },
  { to: '/move', label: tr('Move'), icon: 'route' },
  { to: '/book', label: tr('Book'), icon: 'calcheck' },
  { to: '/dress', label: tr('Dress'), icon: 'shirt' },
  { to: '/packing', label: tr('Packing'), icon: 'bag' },
  { to: '/settings', label: tr('Settings'), icon: 'sliders' },
]
export const MORE_LINKS = MORE

function Splash() {
  return (
    <div className="min-h-dvh grid place-items-center">
      <div className="text-center">
        <Icon name="peak" size={46} className="mx-auto text-pine" />
        <p className="serif text-[1.6rem] mt-3">{tr('Family Plan')}</p>
      </div>
    </div>
  )
}

export function App() {
  const app = useApp()
  const [loc] = useLocation()
  const mode = useThemeMode()
  const [onboarding, setOnboarding] = useState(() => sessionStorage.getItem('bozel-onboard') === '1')

  useEffect(() => {
    applyTheme(mode)
    const t = setInterval(() => applyTheme(), 60000)
    return () => clearInterval(t)
  }, [mode])
  useEffect(() => { window.scrollTo(0, 0) }, [loc])

  const me = app.session?.me
  let body
  if (!app.ready) body = <Splash />
  else if (loc.startsWith('/setup')) body = <Setup />
  else if (!me || onboarding || loc.startsWith('/join')) {
    body = <Join start={() => { sessionStorage.setItem('bozel-onboard', '1'); setOnboarding(true) }} done={() => { sessionStorage.removeItem('bozel-onboard'); setOnboarding(false) }} />
  } else if (me.role === 'friend') body = <Friend />
  else body = <Shell />
  return <>{body}<Toasts /></>
}

function Shell() {
  const trip = useTrip()
  const app = useApp()
  const me = useMe()
  const [loc] = useLocation()
  const [sheet, setSheet] = useState(false)
  useEffect(() => startReminders(), [])

  if (!trip) {
    return (
      <div className="min-h-dvh grid place-items-center px-6 safe-t">
        <Empty icon="snow" title={app.lastSync ? tr('The plan has not been loaded yet') : tr('Getting the plan')}>
          <p>{app.lastSync ? (isAdmin(me) ? tr('Open your private setup link once to load the trip into the database.') : tr('Dru still has to load the trip. Try again in a minute.')) : app.online ? tr('One moment.') : tr('No signal. The plan downloads the first time you are online.')}</p>
          <button type="button" className="btn btn-pine press mt-5" onClick={() => void pull(true)}><Icon name="refresh" size={19} />{tr('Try again')}</button>
        </Empty>
      </div>
    )
  }

  const active = (to: string) => (to === '/' ? loc === '/' : loc.startsWith(to))
  return (
    <>
      <main className="page mx-auto max-w-[34rem]">
        <Switch>
          <Route path="/" component={Today} />
          <Route path="/days/:date?">{(p) => <Days date={p.date} />}</Route>
          <Route path="/eat" component={EatDo} />
          <Route path="/do">{() => <Do />}</Route>
          <Route path="/eat-all">{() => <Eat />}</Route>
          <Route path="/admin" component={Admin} />
          <Route path="/ask" component={Ask} />
          <Route path="/family" component={Family} />
          <Route path="/money" component={Money} />
          <Route path="/book" component={BookPage} />
          <Route path="/advisor" component={Advisor} />
          <Route path="/move" component={Move} />
          <Route path="/dress" component={Dress} />
          <Route path="/packing" component={Packing} />
          <Route path="/settings" component={Settings} />
          <Route component={Today} />
        </Switch>
      </main>
      <nav className="tabbar fixed bottom-0 inset-x-0 z-40 safe-b noprint" aria-label={tr('Main')}>
        {isAdmin(me) ? (
        <div className="mx-auto max-w-[34rem] grid grid-cols-[1fr_1fr_auto_1fr_1fr] items-end px-1">
          {TABS.slice(0, 2).map((t) => <Tab key={t.to} {...t} on={active(t.to)} />)}
          <div className="grid place-items-center px-1 pb-1">
            <button type="button" aria-label={tr('Quick actions')} data-testid="fab" onClick={() => { buzz(8); setSheet(true) }}
              className="press grid place-items-center w-[3.4rem] h-[3.4rem] -mt-5 rounded-full bg-pine text-onpine" style={{ boxShadow: 'var(--shadow-lift)' }}>
              <Icon name="plus" size={28} stroke={2.6} />
            </button>
          </div>
          {TABS.slice(2).map((t) => <Tab key={t.to} {...t} on={active(t.to)} badge={t.to === '/family' ? <ChatBadge /> : undefined} />)}
        </div>
        ) : (
        <div className="mx-auto max-w-[34rem] grid grid-cols-4 items-end px-1">
          {TABS.map((t) => <Tab key={t.to} {...t} on={active(t.to)} badge={t.to === '/family' ? <ChatBadge /> : undefined} />)}
        </div>
        )}
      </nav>
      <ActionSheet open={sheet} onClose={() => setSheet(false)} />
    </>
  )
}

function Tab({ to, id, label, icon, on, badge }: { to: string; id: string; label: string; icon: string; on: boolean; badge?: React.ReactNode }) {
  return (
    <Link href={to} aria-current={on ? 'page' : undefined} data-testid={`tab-${id}`}
      className={`press relative flex flex-col items-center justify-center gap-0.5 min-h-[3.7rem] pt-1.5 pb-1 ${on ? 'text-pine' : 'text-ink2'}`}>
      <span className="tabicon" data-on={on || undefined}><Icon name={icon} size={24} stroke={1.6} /></span>
      <span className={`text-[13px] whitespace-nowrap leading-none ${on ? 'font-semibold' : 'font-normal'}`}>{label}</span>
      {badge}
    </Link>
  )
}

function ChatBadge() {
  const msgs = useDocs<{ by: string; at: string }>('msg')
  const me = useMe()
  const [loc] = useLocation()
  const [seen, setSeen] = useState(() => localStorage.getItem('bozel-chat-seen') ?? '')
  useEffect(() => {
    if (loc.startsWith('/family')) { const now = new Date().toISOString(); localStorage.setItem('bozel-chat-seen', now); setSeen(now) }
  }, [loc, msgs.length])
  const n = useMemo(() => msgs.filter((m) => m.data.by !== me?.id && m.data.at > seen).length, [msgs, seen, me?.id])
  if (!n || loc.startsWith('/family')) return null
  return <span className="absolute top-1 right-[18%] min-w-[1.3rem] h-[1.3rem] px-1 rounded-full bg-wood text-white text-[0.76rem] font-bold grid place-items-center num" aria-label={tr('{0} new messages', { 0: n })}>{n > 9 ? '9+' : n}</span>
}

function ActionSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const days = useDays()
  const now = useNow()
  const me = useMe()
  const [, go] = useLocation()
  const mode = useThemeMode()
  const [adding, setAdding] = useState(false)
  const [note, setNote] = useState('')
  const date = focusDate(days, now.date)
  const day = days.find((d) => d.date === date)
  const ticks = useDocs<{ done: boolean }>('tick')
  const next = useMemo(() => {
    if (!day) return undefined
    const done = new Set(ticks.filter((t) => t.data.done).map((t) => t.id.slice(5)))
    const list = sortBlocks(day.blocks).filter((b) => !done.has(b.id))
    const isToday = day.date === now.date
    return (isToday ? list.find((b) => b.start + Math.max(b.dur, 20) >= now.min - 30) : undefined) ?? list[0]
  }, [day, ticks, now.date, now.min])
  const admin = isAdmin(me)

  return (
    <>
      <Sheet open={open && !adding} onClose={onClose} title={tr('Quick actions')}>
        {next && day && (
          <button type="button" data-testid="tick-next" className="press w-full card p-4 flex items-center gap-3.5 text-left"
            onClick={() => { setTick(next.id, true); buzz([10, 30, 14]); toast(tr('Done: {0}', { 0: next.title.slice(0, 40) }), 'ok', { label: tr('Undo'), run: () => setTick(next.id, false) }); onClose() }}>
            <span className="grid place-items-center w-14 h-14 rounded-full bg-pine text-onpine shrink-0"><Icon name="check" size={30} stroke={3} /></span>
            <span className="min-w-0">
              <span className="block text-ink2 font-semibold text-[0.94rem]">{tr('Tick the next thing,')} {shortDate(day.date)}</span>
              <span className="block font-bold text-[1.1rem] leading-snug"><span className="num">{next.label ?? hm(next.start)}</span> {next.title}</span>
            </span>
          </button>
        )}
        <div className="grid grid-cols-2 gap-2.5 mt-3">
          <button type="button" className="btn btn-soft press !justify-start !rounded-2xl !min-h-[3.6rem]" data-testid="add-to-day" onClick={() => setAdding(true)}>
            <Icon name="plus" />{admin ? tr('Add a step') : tr('Suggest')}
          </button>
          <button type="button" className="btn btn-soft press !justify-start !rounded-2xl !min-h-[3.6rem]" onClick={() => { onClose(); go('/family?seg=chat') }}>
            <Icon name="chat" />{tr('Family chat')}
          </button>
        </div>
        <p className="font-bold mt-5 mb-2">{tr('More')}</p>
        <div className="grid grid-cols-3 gap-2.5">
          {MORE.map((m) => (
            <button key={m.to} type="button" data-testid={`more-${m.label.toLowerCase()}`} className="press card flex flex-col items-center justify-center gap-1.5 min-h-[5.2rem] font-semibold" onClick={() => { onClose(); go(m.to) }}>
              <Icon name={m.icon} size={26} className="text-pine" />{m.label}
            </button>
          ))}
        </div>
        <p className="font-bold mt-5 mb-2">{tr('Screen')}</p>
        <Seg<ThemeMode> label={tr('Screen look')} value={mode} onChange={setMode} options={(['auto', 'light', 'dark', 'sun'] as ThemeMode[]).map((v) => ({ v, t: THEME_LABEL[v] }))} />
        <p className="text-ink2 text-[0.94rem] mt-2">{tr('Sun is the high contrast look for bright light on the slopes.')}</p>
      </Sheet>
      {day && admin && <AddBlockSheet day={getData(`day:${day.date}`) ?? day} open={open && adding} onClose={() => { setAdding(false); onClose() }} />}
      {day && !admin && (
        <Sheet open={open && adding} onClose={() => { setAdding(false); onClose() }} title={tr('Suggest for {0}', { 0: shortDate(day.date) })}>
          <p className="text-ink2">{tr('Dru changes the plan. Your idea goes to him and the family can vote on it.')}</p>
          <textarea className="field mt-3" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr('For example: hot chocolate in the village at 16:00')} maxLength={300} data-testid="suggest-text" />
          <button type="button" className="btn btn-pine press w-full mt-3" disabled={!note.trim()} data-testid="suggest-send"
            onClick={() => { suggest({ type: 'note', date: day.date, title: note.trim() }); setNote(''); setAdding(false); onClose() }}>{tr('Send to Dru')}</button>
        </Sheet>
      )}
    </>
  )
}
