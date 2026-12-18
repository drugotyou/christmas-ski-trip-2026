import { useRef, useState } from 'react'
import { useLocation } from 'wouter'
import { askAi } from '../sync/backend'
import { token } from '../sync/store'
import { Icon, PageHead } from '../ui/kit'
import { tr } from '../i18n'

type Turn = { role: 'user' | 'assistant'; content: string }
const HINTS = ['A che ora usciamo domani?', 'Dove mangiamo stasera?', 'Cosa metto per sciare?', 'Aston può venire a cena?']

/** Ask Claude about the trip. It reads the saved plan on the server and answers; it cannot book or change anything. */
export function Ask() {
  const [, go] = useLocation()
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const send = (q: string) => {
    q = q.trim()
    if (!q || busy) return
    const history = turns
    setTurns([...history, { role: 'user', content: q }]); setText(''); setBusy(true); setErr('')
    askAi(token(), q, history)
      .then((a) => setTurns((t) => [...t, { role: 'assistant', content: a }]))
      .catch((e: { code?: string }) => setErr(e.code ?? 'AI_ERROR'))
      .finally(() => { setBusy(false); setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 50) })
  }
  return (
    <div data-testid="ask-page" className="pb-40">
      <PageHead title={tr('Ask Claude')} sub={tr('It knows the plan. It cannot book or change anything.')} back={() => go('/')} />
      {turns.length === 0 && (
        <ul className="mx-6 mt-4 card px-6 divide-y divide-line">
          {HINTS.map((h) => <li key={h}><button type="button" className="press flex w-full items-center gap-3 py-4 text-left" onClick={() => send(h)}><span className="flex-1">{h}</span><Icon name="right" className="text-ink2" /></button></li>)}
        </ul>
      )}
      <div className="mx-6 mt-4 space-y-4" aria-live="polite">
        {turns.map((t, i) => t.role === 'user'
          ? <p key={i} className="text-ink2">{t.content}</p>
          : <div key={i} className="card p-6 whitespace-pre-line" data-testid="ai-answer">{t.content}</div>)}
        {busy && <p className="text-ink2">{tr('Thinking')}</p>}
        {err && <p className="text-warn" data-testid="ai-error">{err === 'NOT_CONFIGURED' ? tr('Claude is not switched on yet. Dru has to add the key.') : err === 'SLOW_DOWN' ? tr('Too many questions this hour. Try again later.') : err === 'NETWORK' ? tr('No signal. Try again when you are online.') : tr('Claude could not answer right now.')}</p>}
        {turns.some((t) => t.role === 'assistant') && <p className="text-ink2 text-[0.875rem]">{tr('An AI answer from the saved plan. It cannot book or change anything. Check what matters.')}</p>}
        <div ref={end} />
      </div>
      <form className="fixed inset-x-0 z-20 mx-auto max-w-[34rem] px-6 flex gap-2" style={{ bottom: 'calc(5.6rem + env(safe-area-inset-bottom, 0px))' }} onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <input className="field flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('Write your question')} aria-label={tr('Write your question')} enterKeyHint="send" maxLength={500} data-testid="ai-input" />
        <button type="submit" className="btn btn-pine press !px-4" aria-label={tr('Ask')} disabled={!text.trim() || busy} data-testid="ai-go"><Icon name="send" /></button>
      </form>
    </div>
  )
}
