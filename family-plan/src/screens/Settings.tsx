import { useEffect, useState } from 'react'
import { useLocation } from 'wouter'
import { toast } from '../lib/bus'
import { buildIcs } from '../lib/ics'
import { askNotify, checkReminders, notifyState, remindersOn, setRemindersOn, showNote } from '../lib/notify'
import { remindersFor } from '../lib/reminders'
import { allDays, focusDate, useDays, useNow, useTrip } from '../lib/select'
import { copyText, download } from '../lib/share'
import { setMode, THEME_LABEL, useThemeMode, type ThemeMode } from '../lib/theme'
import { ago, hm } from '../lib/time'
import { api, ApiError } from '../sync/backend'
import { isAdmin } from '../sync/permissions'
import { flush, pull, signOut, token, useApp, useMe } from '../sync/store'
import { MemberAvatar } from '../ui/bits'
import { Icon, Note, PageHead, Section, Seg, Sheet, Toggle } from '../ui/kit'
import { getLang, LANGS, setLang, tr, type Lang } from '../i18n'
import { simpleOn } from './Today'

export function Settings() {
  const [, go] = useLocation()
  const app = useApp()
  const me = useMe()
  const trip = useTrip()
  const mode = useThemeMode()
  const days = useDays()
  const now = useNow()
  const [perm, setPerm] = useState(notifyState())
  const [remind, setRemind] = useState(remindersOn())
  const [reset, setReset] = useState<null | 'plan' | 'all'>(null)
  const [busy, setBusy] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [simple, setSimple] = useState(() => simpleOn(me?.person))
  const [showKey, setShowKey] = useState(false)
  const admin = isAdmin(me)
  const day = days.find((d) => d.date === focusDate(days, now.date))
  const rems = day ? remindersFor(day) : []

  useEffect(() => { setInstalled(matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true) }, [])

  const doReset = async (scope: 'plan' | 'all') => {
    setBusy(true)
    try {
      const r = await api.seedReset(token(), scope)
      await pull(true)
      toast(tr('Plan reset. {0} items restored.', { 0: r.restored }), 'ok')
    } catch (e) { toast(e instanceof ApiError && e.code === 'BOZEL_NO_SEED' ? tr('No saved plan to reset to. Open the setup link first.') : tr('The reset did not work. Check the signal.'), 'warn') }
    setBusy(false)
    setReset(null)
  }

  return (
    <div data-testid="settings">
      <PageHead title={tr('Settings')} back={() => go('/')} />
      {me && (
        <button type="button" className="press mx-4 mt-2 card p-4 flex items-center gap-3.5 w-[calc(100%-2rem)] text-left" onClick={() => go('/family')}>
          <MemberAvatar id={me.id} name={me.name} color={me.color} size={52} />
          <span className="flex-1 min-w-0"><span className="block font-bold text-[1.15rem]">{me.name}</span><span className="block text-ink2">{me.role === 'admin' ? tr('Admin: you can change the plan') : tr('Family: tick, comment, suggest and vote')}</span></span>
          <Icon name="right" className="text-ink2" />
        </button>
      )}

      <Section title={tr('Screen')}>
        <div className="px-4">
          <Seg<ThemeMode> label={tr('Screen look')} value={mode} onChange={setMode} options={(['auto', 'light', 'dark', 'sun'] as ThemeMode[]).map((v) => ({ v, t: THEME_LABEL[v] }))} />
          <p className="text-ink2 text-[0.95rem] mt-2">{tr('Auto turns to Evening after 17:30 French time. Sun is high contrast with bigger type, for glare on the slopes.')}</p>
        </div>
      </Section>

      <Section title={tr('Language and view')}>
        <div className="mx-4 card p-4 space-y-4">
          <Seg label={tr('Language')} value={getLang()} onChange={(v) => setLang(v as Lang)} options={LANGS.map((l) => ({ v: l.id, t: l.label }))} />
          <Toggle label={tr('Simple view')} sub={tr('Very big text and one step at a time on Today.')} on={simple} onChange={(v) => { localStorage.setItem('bozel-simple', v ? '1' : '0'); setSimple(v) }} />
        </div>
      </Section>

      <Section title={tr('Reminders')}>
        <div className="mx-4 card px-4">
          <Toggle on={remind} onChange={(v) => { setRemind(v); setRemindersOn(v); if (v) checkReminders() }} label={tr('Remind me in the app')} sub={tr('Leave the house, Mum\'s lesson, lunch, last lift, dinner, Aston walk, checkout.')} />
        </div>
        <div className="mx-4 mt-2.5">
          {perm === 'granted'
            ? <button type="button" className="btn btn-soft press w-full" onClick={() => void showNote(tr('Family Plan'), tr('Notifications work on this phone.'), 'test')} data-testid="notify-test"><Icon name="bell" size={19} />{tr('Send a test notification')}</button>
            : perm === 'unsupported'
              ? <Note>{tr('This browser cannot show notifications. On iPhone, add the app to the Home Screen first, then come back here.')}</Note>
              : <button type="button" className="btn btn-pine press w-full" onClick={async () => { const p = await askNotify(); setPerm(p); if (p === 'denied') toast(tr('Notifications are blocked for this site in the phone settings.'), 'warn') }} data-testid="notify-ask"><Icon name="bell" size={19} />{tr('Allow notifications')}</button>}
        </div>
        <div className="mx-4 mt-2.5"><Note>{tr('Notifications fire while the app is open or was open recently. For alarms with the app closed, add the week to your calendar: the alarms then belong to the phone.')}</Note></div>
        <div className="mx-4 mt-2.5"><button type="button" className="btn btn-soft press w-full" onClick={() => download('family-plan.ics', 'text/calendar;charset=utf-8', buildIcs(allDays(), trip?.name ?? 'Family Plan'))} data-testid="ics-all"><Icon name="days" size={19} />{tr('Add the whole week to my calendar')}</button></div>
        {rems.length > 0 && (
          <details className="mx-4 mt-2.5 card group">
            <summary className="press-row list-none flex items-center gap-3 px-4 py-3.5 cursor-pointer rounded-[1.25rem]"><span className="flex-1 font-semibold">{tr('Reminders for the next day:')} <span className="num">{rems.length}</span></span><Icon name="down" className="text-ink2 transition-transform group-open:rotate-180" /></summary>
            <ul className="px-4 pb-3 space-y-1.5" data-testid="reminder-list">{rems.map((r) => <li key={r.key} className="flex gap-3"><span className="num font-bold w-[3.4rem] shrink-0">{hm(r.at)}</span><span>{r.title}</span></li>)}</ul>
          </details>
        )}
      </Section>

      <Section title={tr('On this phone')}>
        <div className="mx-4 card p-4">
          <p className="font-bold flex items-center gap-2"><Icon name={app.online ? 'check' : 'offline'} className={app.online ? 'text-pine' : 'text-warn'} />{app.online ? (app.live ? tr('Connected, live updates on') : tr('Connected, checking every few seconds')) : tr('Offline: changes are saved on this phone')}</p>
          <p className="text-ink2 text-[0.95rem] mt-1" data-testid="sync-state">{app.pending ? tr('{0} {1} waiting to send. ', { 0: app.pending, 1: app.pending === 1 ? tr('change') : tr('changes') }) : tr('Everything is sent. ')}{app.lastSync ? tr('Last update {0}.', { 0: ago(new Date(app.lastSync).toISOString()) }) : ''}</p>
          <button type="button" className="btn btn-soft press mt-3" onClick={() => { void flush(); void pull(true).then(() => toast(tr('Up to date.'), 'ok')) }}><Icon name="refresh" size={19} />{tr('Sync now')}</button>
        </div>
        <div className="mx-4 mt-2.5">
          <Note kind={installed ? 'pine' : 'info'}>{installed ? tr('Installed on the Home Screen. It opens with no signal.') : tr('Install it: on iPhone tap Share, then Add to Home Screen. On Android open the browser menu and tap Install app. It then opens with no signal.')}</Note>
        </div>
        <div className="mx-4 mt-2.5 card p-4">
          <p className="font-bold">{tr('Your key')}</p>
          <p className="text-ink2 text-[0.95rem] mt-1">{tr('On iPhone the Home Screen app starts empty. Copy your key here first, open the new icon and paste it there: you carry on as the same person. It works in another browser too. Keep it to yourself, because whoever has it acts as you.')}</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button type="button" className="btn btn-soft press" onClick={() => void copyText(token(), tr('Key copied. Paste it in the Home Screen app.'))} data-testid="copy-key"><Icon name="copy" size={19} />{tr('Copy my key')}</button>
            <button type="button" className="btn btn-line press" aria-expanded={showKey} onClick={() => setShowKey((v) => !v)} data-testid="show-key">{showKey ? tr('Hide it') : tr('Show it')}</button>
          </div>
          {showKey && <p className="mt-3 p-3 rounded-xl bg-surface2 num break-all select-all text-[0.95rem]" data-testid="my-key">{token()}</p>}
        </div>
      </Section>

      {admin && (
        <Section title={tr('Reset the plan')}>
          <div className="mx-4 space-y-2.5">
            <p className="text-ink2">{tr('Puts the plan back to the version loaded from the PDF and the research.')}</p>
            <button type="button" className="btn btn-line press w-full" onClick={() => setReset('plan')} data-testid="reset-plan">{tr('Reset the plan, keep chat and expenses')}</button>
            <button type="button" className="btn btn-danger press w-full" onClick={() => setReset('all')} data-testid="reset-all">{tr('Reset everything')}</button>
          </div>
        </Section>
      )}

      <Section title={tr('About')}>
        <div className="mx-4 card p-4 space-y-2">
          <p>{tr('Facts come from your PDF plan and from official pages checked on')} <span className="num">{trip?.checked}</span>{tr('. Each one links to its source. Anything not verified says to confirm.')}</p>
          <p>{tr('Weather, snow and lift status are links to the official pages. This app shows no live data of its own.')}</p>
          <p>{tr('The advisor follows fixed rules. It is not a live AI.')}</p>
        </div>
        <div className="mx-4 mt-3"><button type="button" className="btn btn-line press w-full" onClick={() => { if (app.pending) { toast(tr('Wait for your changes to send first.'), 'warn'); return } void signOut().then(() => go('/join')) }} data-testid="sign-out"><Icon name="logout" size={19} />{tr('Leave the trip on this phone')}</button></div>
      </Section>

      {reset && (
        <Sheet open onClose={() => setReset(null)} title={reset === 'all' ? tr('Reset everything?') : tr('Reset the plan?')}>
          <p>{reset === 'all' ? tr('The plan goes back to the loaded version. Ticks, votes, comments, chat, photos, expenses and booking statuses are all deleted for everyone. This cannot be undone.') : tr('Days, restaurants, bookings and lists go back to the loaded version. Ticks, votes, comments and booking statuses are deleted. Chat and expenses stay. This cannot be undone.')}</p>
          <button type="button" className="btn btn-danger press w-full mt-5" disabled={busy} onClick={() => void doReset(reset)} data-testid="reset-confirm">{busy ? tr('Resetting') : reset === 'all' ? tr('Yes, reset everything') : tr('Yes, reset the plan')}</button>
          <button type="button" className="btn btn-soft press w-full mt-2.5" onClick={() => setReset(null)}>{tr('Keep it as it is')}</button>
        </Sheet>
      )}
    </div>
  )
}
