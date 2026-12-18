import { useState, type ReactNode } from 'react'
import { addComment, castVote, deleteDoc, memberName, setBookState, useComments, useVotes, type BState } from '../lib/select'
import { usePhoto } from '../lib/photos'
import { copyText } from '../lib/share'
import { ago, dayNum, dayShort } from '../lib/time'
import { isAdmin } from '../sync/permissions'
import { flush, pull, useApp, useData, useMe } from '../sync/store'
import { BOOK_LABEL, BOOK_STATUS, type Book, type BookStatus, type Day, type Trip } from '../sync/types'
import { Avatar, Icon } from './kit'
import { tr } from '../i18n'

export function DayChips({ days, value, onChange, today }: { days: Day[]; value?: string; onChange: (date: string) => void; today?: string }) {
  return (
    <div className="hscroll noscroll" role="tablist" aria-label={tr('Day')}>
      {days.map((d) => (
        <button key={d.date} type="button" role="tab" aria-selected={value === d.date} aria-pressed={value === d.date} onClick={() => onChange(d.date)} data-testid={`daychip-${d.date}`}
          className="chip press flex-col !gap-0 !min-h-[3.5rem] !px-3.5 !rounded-2xl shrink-0">
          <span className="text-[0.82rem] leading-tight">{dayShort(d.date)}</span>
          <span className="num text-[1.15rem] font-bold leading-tight">{dayNum(d.date)}</span>
          {today === d.date && <span className="w-4 h-1 rounded-full bg-wood" aria-label={tr('today')} />}
        </button>
      ))}
    </div>
  )
}

export function VoteBar({ target, label = tr('Vote') }: { target: string; label?: string }) {
  const v = useVotes(target)
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className="chip press" aria-pressed={v.mine > 0} onClick={() => castVote(target, 1)} data-testid="vote-up" aria-label={tr('Vote yes. {0} so far', { 0: v.up })}>
        <Icon name="thumb" size={18} /><span className="num">{v.up}</span>
      </button>
      <button type="button" className="chip press" aria-pressed={v.mine < 0} onClick={() => castVote(target, -1)} aria-label={tr('Vote no. {0} so far', { 0: v.down })}>
        <Icon name="thumb" size={18} style={{ transform: 'rotate(180deg)' }} /><span className="num">{v.down}</span>
      </button>
      {v.voters.length > 0 && <span className="text-[0.92rem] text-ink2 min-w-0 truncate">{v.voters.filter((x) => x.data.v > 0).map((x) => memberName(x.id.split(':').pop())).join(', ')}</span>}
    </div>
  )
}

export function Comments({ target, placeholder = tr('Add a comment') }: { target: string; placeholder?: string }) {
  const list = useComments(target)
  const me = useMe()
  const [text, setText] = useState('')
  return (
    <div>
      {list.length > 0 && (
        <ul className="space-y-2 mb-3">
          {list.map((c) => (
            <li key={c.id} className="card px-3.5 py-2.5">
              <p className="text-[0.92rem] text-ink2 font-semibold">{memberName(c.data.by)}, {ago(c.data.at)}</p>
              <p className="select-text">{c.data.body}</p>
              {(c.data.by === me?.id || isAdmin(me)) && <button type="button" className="press text-[0.92rem] underline text-ink2 min-h-[2.4rem]" onClick={() => deleteDoc(c.id)}>{tr('Delete')}</button>}
            </li>
          ))}
        </ul>
      )}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addComment(target, text); setText('') }}>
        <input className="field flex-1" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="send" aria-label={placeholder} />
        <button type="submit" className="btn btn-pine press px-4" aria-label={tr('Send')} disabled={!text.trim()}><Icon name="send" size={20} /></button>
      </form>
    </div>
  )
}

const STATUS_CLASS: Record<BookStatus, string> = { tobook: 'tag-warn', requested: 'tag-wood', confirmed: 'tag-pine', paid: 'tag-pine', cancelled: '' }
export function StatusTag({ status }: { status: BookStatus }) {
  return (
    <span className={`tag ${STATUS_CLASS[status]}`} style={status === 'cancelled' ? { textDecoration: 'line-through' } : undefined} data-testid="status-tag">
      {(status === 'confirmed' || status === 'paid') && <Icon name="check" size={14} stroke={3} />}
      {BOOK_LABEL[status]}
    </span>
  )
}

export function BookStatusPicker({ id, book }: { id: string; book: Book }) {
  const state = useData<BState>(`bstate:${id}`)
  const status = state?.status ?? book.status ?? 'tobook'
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tr('Booking status')}>
        {BOOK_STATUS.map((s) => (
          <button key={s} type="button" role="radio" aria-checked={status === s} aria-pressed={status === s} className="chip press" data-testid={`status-${s}`} onClick={() => setBookState(id, { status: s })}>
            {BOOK_LABEL[s]}
          </button>
        ))}
      </div>
      {state?.at && <p className="text-[0.92rem] text-ink2 mt-2">{tr('Updated')} {ago(state.at)}{state.by ? tr(' by {0}', { 0: memberName(state.by) }) : ''}</p>}
    </div>
  )
}

export function SyncPill() {
  const app = useApp()
  if (app.online && !app.pending) return null
  return (
    <button type="button" onClick={() => { void flush(); void pull() }} className="press tag tag-warn !py-1.5 !px-3" data-testid="sync-pill" aria-live="polite">
      <Icon name={app.online ? 'refresh' : 'offline'} size={16} />
      {app.online ? tr('Sending {0}', { 0: app.pending }) : app.pending ? tr('Offline. {0} saved on this phone', { 0: app.pending }) : tr('Offline')}
    </button>
  )
}

/** Weather, snow and lift pages. Links only: this app never shows made-up live data. */
export function LiveLinks({ trip, only }: { trip?: Trip; only?: ('weather' | 'snow' | 'lifts' | 'roads')[] }) {
  if (!trip) return null
  const groups: [string, string, keyof Trip['links']][] = [[tr('Weather'), 'sun', 'weather'], [tr('Snow and pistes'), 'snow', 'snow'], [tr('Lifts'), 'gondola', 'lifts'], [tr('Roads and shuttles'), 'car', 'roads']]
  return (
    <div className="card p-4">
      <p className="font-bold text-[1.08rem]">{tr('Weather, snow and lifts')}</p>
      <p className="text-ink2 text-[0.95rem] mt-0.5">{tr('Not live in this app. Open the official pages.')}</p>
      <div className="mt-3 space-y-3">
        {groups.filter(([, , k]) => !only || only.includes(k)).map(([title, icon, k]) => (
          <div key={k}>
            <p className="font-semibold flex items-center gap-2"><Icon name={icon} size={19} className="text-pine" />{title}</p>
            <div className="flex flex-wrap gap-2 mt-1.5">
              {trip.links[k].map((l) => <a key={l.u} href={l.u} target="_blank" rel="noreferrer noopener" className="chip press">{l.t}<Icon name="ext" size={15} /></a>)}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (children == null || children === '' || children === false) return null
  return (
    <div className="py-2.5 border-b border-line last:border-b-0">
      <p className="text-[0.9rem] font-bold text-ink2">{label}</p>
      <div className="mt-0.5 select-text">{children}</div>
    </div>
  )
}

export function CopyBlock({ label, text, lang }: { label: string; text: string; lang?: string }) {
  return (
    <div className="card p-3.5">
      <div className="flex items-center gap-2">
        <p className="font-bold flex-1">{label}</p>
        <button type="button" className="btn btn-soft press !min-h-[2.75rem]" onClick={() => void copyText(text)}>
          <Icon name="copy" size={18} />{tr('Copy')}
        </button>
      </div>
      <p className="mt-2 select-text whitespace-pre-wrap" lang={lang}>{text}</p>
    </div>
  )
}

/** A family member's avatar: their own photo when they have added one, otherwise their initial. */
export function MemberAvatar({ id, name, color, size, ring }: { id?: string | null; name: string; color: string; size?: number; ring?: boolean }) {
  const photoId = useData<{ photo?: string }>(id ? `status:${id}` : undefined)?.photo
  const photo = usePhoto(photoId)
  return <Avatar name={name} color={color} size={size} ring={ring} photo={photo} />
}
