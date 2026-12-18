import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { toast } from '../lib/bus'
import { loadEncryptedSeed } from '../lib/seedfile'
import { usePeople } from '../lib/select'
import { api, ApiError } from '../sync/backend'
import { join, joinWithKey, pull, saveProfile, signOut, token, useApp } from '../sync/store'
import type { Doc } from '../sync/types'
import { ArtTile, type ArtName } from '../ui/art'
import { Avatar, Icon, Note } from '../ui/kit'
import { tr } from '../i18n'

export const COLORS = ['#1f5a41', '#b03a5b', '#1d6fa5', '#b4763a', '#6a4fb3', '#c0472b', '#0f7a80', '#51616f']

const ERR: Record<string, string> = {
  BOZEL_CODE: tr('That code does not work any more. Ask Dru for a new link.'),
  BOZEL_NAME: tr('Type your name, up to 40 letters.'),
  NETWORK: tr('No signal. Try again when you have some.'),
  NO_BACKEND: tr('This copy of the app is not connected to a database.'),
}
const errText = (e: unknown) => ERR[e instanceof ApiError ? e.code : ''] ?? tr('Something went wrong. Try again.')
const KEY_RE = /^[A-Za-z0-9-]{32,120}$/

function codeFromUrl(loc: string): string {
  const fromPath = loc.match(/^\/join\/([A-Za-z0-9-]+)/)?.[1]
  const q = new URLSearchParams(location.search).get('code')
  const h = location.hash.replace(/^#/, '')
  return (fromPath || q || (/^[A-Za-z0-9-]{6,24}$/.test(h) ? h : '') || '').toUpperCase()
}

const TOUR: { icon: string; art: ArtName; tone: 'sun' | 'sky' | 'berry' | 'wood'; title: string; text: string }[] = [
  { icon: 'check', art: 'ticket', tone: 'sun', title: tr('Tick as you go'), text: tr('Tap the circle on any step when it is done. Everyone sees who ticked it and when.') },
  { icon: 'days', art: 'peak', tone: 'sky', title: tr('One day at a time'), text: tr('Swipe left and right between days. Today opens first, with what is happening now.') },
  { icon: 'chat', art: 'camera', tone: 'berry', title: tr('Talk in the day chat'), text: tr('Each day has its own chat for photos, votes and ideas. Dru approves changes to the plan.') },
  { icon: 'offline', art: 'home', tone: 'wood', title: tr('Works with no signal'), text: tr('The plan lives on your phone. Ticks and messages you make in a lift are sent when signal comes back.') },
]

export function Join({ start, done }: { start: () => void; done: () => void }) {
  const app = useApp()
  const [loc, go] = useLocation()
  const me = app.session?.me
  const urlCode = useMemo(() => codeFromUrl(loc), [loc])
  const [step, setStep] = useState<'form' | 'who' | 'tour'>(() => (sessionStorage.getItem('bozel-onboard') === '1' && me ? 'who' : 'form'))
  const [code, setCode] = useState(urlCode)
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[Math.floor(Math.random() * COLORS.length)])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const people = usePeople().filter((p) => !p.dog)
  const [page, setPage] = useState(0)
  const tour = useRef<HTMLDivElement>(null)
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined)
  const toPage = (i: number) => {
    setPage(i)
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    tour.current?.scrollTo({ left: i * tour.current.clientWidth, behavior: calm ? 'auto' : 'smooth' })
  }

  const finish = () => { done(); go('/') }

  // The Home Screen app on iPhone starts with empty storage, so someone who joined in the browser lands here again.
  const standalone = useMemo(() => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true, [])
  const [keyOpen, setKeyOpen] = useState(standalone)
  const [key, setKey] = useState('')
  const [keyErr, setKeyErr] = useState('')
  const openWithKey = async (raw?: string) => {
    const k = (raw ?? key).trim()
    if (busy) return
    setKeyErr('')
    if (!KEY_RE.test(k)) { setKeyErr(tr('That does not look like a key. Copy it again: Settings, then Copy my key.')); return }
    setBusy(true)
    start()
    try {
      await joinWithKey(k)
      finish()
    } catch (e2) {
      done()
      setKeyErr(e2 instanceof ApiError && e2.code === 'BOZEL_AUTH' ? tr('That key does not work. Copy it again in the browser where you joined: Settings, then Copy my key.') : errText(e2))
    }
    setBusy(false)
  }
  const pasteKey = async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim()
      setKey(t)
      if (KEY_RE.test(t)) void openWithKey(t)
      else setKeyErr(tr('No key was copied. Copy it first: Settings, then Copy my key.'))
    } catch {
      setKeyErr(tr('Pasting was not allowed. Press and hold the box, then choose Paste.'))
    }
  }

  if (me && step === 'form' && !busy) {
    return (
      <div className="min-h-dvh flex flex-col justify-center px-5 safe-t safe-b mx-auto max-w-[30rem]">
        <Avatar name={me.name} color={me.color} size={64} />
        <h1 className="serif text-[2rem] mt-4">{tr('You are already in,')} {me.name}</h1>
        <p className="text-ink2 mt-2">{tr('This phone has joined the trip.')}</p>
        <button type="button" className="btn btn-pine press mt-6" onClick={finish} data-testid="open-plan">{tr('Open the plan')}</button>
        <button type="button" className="btn btn-line press mt-3" onClick={() => { void signOut().then(() => setStep('form')) }}>{tr('Join as someone else')}</button>
      </div>
    )
  }

  if (step === 'who' && me) {
    return (
      <div className="min-h-dvh px-5 pt-10 safe-t safe-b mx-auto max-w-[30rem]">
        <h1 className="serif text-[2rem]">{tr('Which one are you?')}</h1>
        <p className="text-ink2 mt-2">{tr('So your packing list and what to wear show first.')}</p>
        <div className="mt-5 grid gap-2.5">
          {people.map((p) => (
            <button key={p.key} type="button" disabled={busy} data-testid={`who-${p.key}`} className="press card flex items-center gap-3.5 px-4 py-3.5 text-left"
              onClick={async () => { setBusy(true); try { await saveProfile(me.name, me.color, p.key) } catch { toast(tr('Saved on this phone only for now.'), 'warn') } setBusy(false); setStep('tour') }}>
              <Avatar name={p.name} color={p.color} size={46} />
              <span className="min-w-0"><span className="block font-bold text-[1.1rem]">{p.name}</span><span className="block text-ink2 text-[0.95rem]">{p.note}</span></span>
            </button>
          ))}
          <button type="button" className="btn btn-line press" data-testid="who-skip" onClick={() => setStep('tour')}>{tr('Someone else')}</button>
        </div>
      </div>
    )
  }

  if (step === 'tour') {
    return (
      <div className="min-h-dvh flex flex-col safe-t safe-b mx-auto max-w-[30rem]">
        <div ref={tour} className="daysnap noscroll flex-1" onScroll={(e) => { const el = e.currentTarget; clearTimeout(settle.current); settle.current = setTimeout(() => setPage(Math.round(el.scrollLeft / Math.max(1, el.clientWidth))), 110) }}>
          {TOUR.map((t) => (
            <section key={t.title} className="px-7 flex flex-col justify-center">
              <ArtTile name={t.art} tone={t.tone} size={112} />
              <h1 className="serif text-[2.15rem] mt-6">{t.title}</h1>
              <p className="text-[1.12rem] mt-3 text-ink2">{t.text}</p>
            </section>
          ))}
        </div>
        <div className="px-5 pb-5">
          <div className="flex justify-center gap-2 mb-4" aria-hidden="true">
            {TOUR.map((t, i) => <span key={t.title} className={`h-2 rounded-full transition-all ${i === page ? 'w-6 bg-pine' : 'w-2 bg-line'}`} />)}
          </div>
          <button type="button" className="btn btn-pine press w-full" data-testid="tour-next"
            onClick={() => { if (page >= TOUR.length - 1) finish(); else toPage(page + 1) }}>
            {page >= TOUR.length - 1 ? tr('Open the plan') : tr('Next')}
          </button>
          {page < TOUR.length - 1 && <button type="button" className="btn press w-full mt-1 text-ink2" data-testid="tour-skip" onClick={finish}>{tr('Skip')}</button>}
        </div>
      </div>
    )
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setErr('')
    if (!code.trim()) { setErr(tr('Type the code from the link Dru sent.')); return }
    if (!name.trim()) { setErr(ERR.BOZEL_NAME); return }
    setBusy(true)
    start()
    try {
      const s = await join(code, name.trim(), color, null)
      if (s.me.role === 'friend') { done(); go('/') } else setStep('who')
    } catch (e2) {
      done()
      setErr(errText(e2))
    }
    setBusy(false)
  }

  const keyPanel = (
    <div className="card p-4" data-testid="key-panel">
      <p className="font-bold">{tr('Already joined on this phone?')}</p>
      <p className="text-ink2 text-[0.95rem] mt-1">{tr('In the browser where you joined, open Settings and tap Copy my key. Paste it here and you carry on as the same person.')}</p>
      <div className="flex gap-2 mt-3">
        <input className="field num min-w-0 flex-1" value={key} onChange={(e) => setKey(e.target.value)} aria-label={tr('Your key')} placeholder={tr('Your key')} autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} data-testid="key-input" />
        {!!navigator.clipboard?.readText && <button type="button" className="btn btn-soft press shrink-0" onClick={() => void pasteKey()} data-testid="key-paste">{tr('Paste')}</button>}
      </div>
      {keyErr && <div className="mt-3" role="alert"><Note kind="warn">{keyErr}</Note></div>}
      <button type="button" className="btn btn-pine press w-full mt-3" disabled={busy || !key.trim()} onClick={() => void openWithKey()} data-testid="key-go">{busy ? tr('Opening') : tr('Open my plan')}</button>
    </div>
  )

  return (
    <div className="min-h-dvh mx-auto max-w-[30rem]">
      <div className="photo-head h-[38dvh] min-h-[15rem]">
        <img src="/photos/forest.webp" alt="" />
        <div className="scrim" />
        <div className="absolute inset-x-0 bottom-0 p-5 text-white safe-t">
          <p className="font-semibold text-[1.02rem]">{tr('Family Plan')}</p>
          <h1 className="serif text-[2.3rem]">{tr('Join the ski week')}</h1>
        </div>
      </div>
      {standalone && <div className="px-5 pt-5">{keyPanel}</div>}
      <form className="px-5 pt-5 pb-5" onSubmit={submit} noValidate>
        {standalone && <p className="font-bold text-ink2 mb-3">{tr('First time here? Join below.')}</p>}
        <label className="block">
          <span className="font-bold">{tr('Your name')}</span>
          <input className="field mt-1.5" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" autoCapitalize="words" maxLength={40} placeholder={tr('As the family knows you')} data-testid="join-name" enterKeyHint="go" />
        </label>
        <fieldset className="mt-4">
          <legend className="font-bold">{tr('Your colour')}</legend>
          <div className="flex flex-wrap gap-2.5 mt-2">
            {COLORS.map((c) => (
              <button key={c} type="button" aria-label={tr('Colour {0}', { 0: c })} aria-pressed={color === c} onClick={() => setColor(c)} className="press w-12 h-12 rounded-full grid place-items-center" style={{ background: c, boxShadow: color === c ? '0 0 0 3px var(--bg), 0 0 0 6px var(--ink)' : undefined }}>
                {color === c && <Icon name="check" size={22} stroke={3} className="text-white" />}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block mt-4">
          <span className="font-bold">{tr('Family code')}</span>
          <input className="field mt-1.5 num tracking-widest uppercase" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} placeholder={tr('From the link Dru sent')} data-testid="join-code" />
        </label>
        {err && <div className="mt-4" role="alert"><Note kind="warn">{err}</Note></div>}
        <button type="submit" className="btn btn-pine press w-full mt-5" disabled={busy} data-testid="join-go">{busy ? tr('Joining') : tr('Join')}</button>
        <p className="text-ink2 text-[0.95rem] mt-4">{tr('No password and no email. The link is the key, so only share it with the family.')}</p>
      </form>
      <div className="px-5 pb-8 safe-b">
        {!standalone && (keyOpen
          ? keyPanel
          : <button type="button" className="btn btn-line press w-full" onClick={() => setKeyOpen(true)} data-testid="key-open">{tr('I already joined: use my key')}</button>)}
      </div>
    </div>
  )
}

/** One time loading of the trip into the database. Opened from a private link that carries the admin code and the seed key. */
export function Setup() {
  const app = useApp()
  const [, go] = useLocation()
  const params = useMemo(() => new URLSearchParams(location.hash.replace(/^#/, '')), [])
  const code = params.get('code') ?? ''
  const key = params.get('k') ?? ''
  const [docs, setDocs] = useState<Doc[] | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [msg, setMsg] = useState('')
  const me = app.session?.me

  useEffect(() => {
    if (!key) return
    loadEncryptedSeed(key).then(setDocs).catch(() => setMsg(tr('The key in this link does not open the trip file.')))
  }, [key])

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const d of docs ?? []) c[d.kind] = (c[d.kind] ?? 0) + 1
    return c
  }, [docs])

  const run = async () => {
    if (!docs) return
    setState('busy')
    setMsg('')
    try {
      if (!me || me.role !== 'admin') {
        if (me) await signOut()
        await join(code, tr('Setup'), '#51616f', null)
      }
      const res = await api.seedLoad(token(), docs, true)
      await pull(true)
      setMsg(tr('{0} items are in the database.', { 0: res.loaded }))
      setState('done')
    } catch (e) {
      setMsg(e instanceof ApiError && e.code === 'BOZEL_DENIED' ? tr('This code is not an admin code.') : errText(e))
      setState('idle')
    }
  }

  return (
    <div className="min-h-dvh px-5 pt-10 pb-10 safe-t mx-auto max-w-[30rem]">
      <h1 className="serif text-[2rem]">{tr('Load the trip')}</h1>
      <p className="text-ink2 mt-2">{tr('This puts the full plan into the database and keeps a copy for the reset button. Ticks, chat and expenses are kept.')}</p>
      {!key || !code ? <div className="mt-5"><Note kind="warn">{tr('This page needs the private setup link.')}</Note></div> : null}
      {docs && (
        <div className="card p-4 mt-5">
          <p className="font-bold">{tr('In the trip file')}</p>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 num">
            {Object.entries(counts).map(([k, n]) => <li key={k} className="flex justify-between"><span>{k}</span><span className="font-bold">{n}</span></li>)}
          </ul>
        </div>
      )}
      {msg && <div className="mt-5" role="status"><Note kind={state === 'done' ? 'pine' : 'warn'}>{msg}</Note></div>}
      {state !== 'done'
        ? <button type="button" className="btn btn-pine press w-full mt-6" disabled={!docs || !code || state === 'busy'} onClick={run} data-testid="setup-run">{state === 'busy' ? tr('Loading') : tr('Load the plan')}</button>
        : <button type="button" className="btn btn-pine press w-full mt-6" onClick={() => { history.replaceState(null, '', '/'); go('/') }} data-testid="setup-open">{tr('Open the plan')}</button>}
    </div>
  )
}
