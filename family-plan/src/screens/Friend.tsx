import { useMemo, useState } from 'react'
import { setBookState, useBookings, usePeople, type BState } from '../lib/select'
import { copyText } from '../lib/share'
import { longDate, shortDate } from '../lib/time'
import { signOut, token, useData, useDoc, useMe } from '../sync/store'
import type { Book, Guide, Rest } from '../sync/types'
import { BookStatusPicker, CopyBlock, Fact, StatusTag, SyncPill } from '../ui/bits'
import { Empty, Icon, Note, Sheet, Sources, Tbc, tel } from '../ui/kit'

const fill = (t: string, b: Book) => t
  .replace(/\[date\]/g, b.date ? longDate(b.date) : '[date]')
  .replace(/\[heure\]|\[time\]/g, b.time ?? '[time]')
  .replace(/\[quatre\]|\[four\]|\[4\]/g, String(b.party ?? 4))

/** The page a helper sees: restaurant bookings only. No family chat, no money, no schedule. */
export function Friend() {
  const me = useMe()
  const brief = useData<Guide>('guide:brief')
  const tasks = useBookings()
  const [open, setOpen] = useState<string | null>(null)
  const cur = tasks.find((t) => t.id === open)
  const left = tasks.filter((t) => { const s = t.state?.status ?? t.book.status ?? 'tobook'; return s === 'tobook' || s === 'requested' }).length

  return (
    <div className="min-h-dvh mx-auto max-w-[34rem] pb-12">
      <header className="px-4 pt-6 safe-t">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-pine">Hello {me?.name}</p>
            <h1 className="serif text-[2rem]">{brief?.title ?? 'Booking brief'}</h1>
          </div>
          <SyncPill />
        </div>
        {brief?.intro && <p className="mt-3 text-[1.05rem]">{brief.intro}</p>}
      </header>

      {brief && (
        <section className="px-4 mt-5">
          <div className="card px-4 py-1">
            <Fact label="Who">{brief.party}</Fact>
            <Fact label="Name">{brief.name}</Fact>
            <Fact label="The dog question">{brief.dog}</Fact>
            <Fact label="Table">{brief.table}</Fact>
            <Fact label="Allergies">{brief.allergies}</Fact>
            <Fact label="Rules">{brief.rules}</Fact>
          </div>
        </section>
      )}

      <section className="mt-6">
        <div className="px-4 flex items-end gap-2">
          <h2 className="font-bold text-[1.2rem] flex-1">Tables to book</h2>
          <span className="tag tag-warn num">{left} open</span>
        </div>
        {tasks.length === 0 && <Empty icon="calcheck" title="Nothing to book yet">Dru has not shared any tables. Check again later.</Empty>}
        <ul className="px-4 mt-3 space-y-2.5">
          {tasks.map((t) => (
            <li key={t.id}>
              <button type="button" className="press card w-full text-left p-4 flex items-center gap-3" onClick={() => setOpen(t.id)} data-testid={`task-${t.id}`}>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-[1.08rem] leading-snug">{t.book.title}</span>
                  <span className="block text-ink2 mt-0.5 num">{t.book.date ? shortDate(t.book.date) : ''}{t.book.time ? `, ${t.book.time}` : ''}{t.book.party ? `, table for ${t.book.party}` : ''}</span>
                  {t.book.deadline && <span className="block text-[0.94rem] mt-0.5">Book by {shortDate(t.book.deadline)}</span>}
                </span>
                <StatusTag status={t.state?.status ?? t.book.status ?? 'tobook'} />
              </button>
            </li>
          ))}
        </ul>
      </section>

      {brief && (
        <section className="px-4 mt-6 space-y-2.5">
          <h2 className="font-bold text-[1.2rem]">What to say</h2>
          <CopyBlock label="Phone, French" text={brief.fr} lang="fr" />
          <CopyBlock label="Phone, English" text={brief.en} />
          <CopyBlock label="WhatsApp or email, French" text={brief.msgFr} lang="fr" />
          <CopyBlock label="WhatsApp or email, English" text={brief.msgEn} />
        </section>
      )}

      <section className="px-4 mt-8">
        <Note>You only see the restaurant bookings. The family chat, money and schedule are not shared with this link.</Note>
        <p className="text-ink2 text-[0.95rem] mt-4">Adding this page to the iPhone Home Screen? It starts empty there. Copy your key first, then paste it where it says Your key.</p>
        <button type="button" className="btn btn-soft press w-full mt-2.5" onClick={() => void copyText(token(), 'Key copied. Paste it where it says Your key.')} data-testid="copy-key"><Icon name="copy" size={19} />Copy my key</button>
        <button type="button" className="btn btn-line press w-full mt-2.5" onClick={() => void signOut()}><Icon name="logout" size={19} />Leave on this phone</button>
      </section>

      {cur && <TaskSheet id={cur.id} book={cur.book} onClose={() => setOpen(null)} brief={brief} />}
    </div>
  )
}

export function TaskSheet({ id, book, onClose, brief, assign }: { id: string; book: Book; onClose: () => void; brief?: Guide; assign?: boolean }) {
  const people = usePeople().filter((p) => p.adult && !p.dog)
  const rest = useDoc<Rest>(book.restId)?.data
  const state = useData<BState>(`bstate:${id}`)
  const [note, setNote] = useState(state?.note ?? '')
  const phone = book.phone ?? rest?.phone
  const url = book.url ?? rest?.bookUrl ?? rest?.web
  const email = book.email ?? rest?.email
  const fr = book.fr ?? (brief ? fill(brief.fr, book) : undefined)
  const en = book.en ?? (brief ? fill(brief.en, book) : undefined)
  const msg = useMemo(() => (brief?.msgFr ? fill(brief.msgFr, book) : fr), [brief, book, fr])
  return (
    <Sheet open onClose={onClose} title={book.title}>
      <div className="flex flex-wrap gap-2 items-center">
        {book.date && <span className="tag num">{shortDate(book.date)}{book.time ? `, ${book.time}` : ''}</span>}
        {book.party && <span className="tag">Table for {book.party}</span>}
        {book.deadline && <span className="tag tag-warn">Book by {shortDate(book.deadline)}</span>}
        {book.money && <span className="tag tag-wood">Free cancellation only</span>}
      </div>
      <div className="flex flex-wrap gap-2 mt-4">
        {phone && <a className="btn btn-pine press" href={tel(phone)}><Icon name="phone" size={19} />{phone}</a>}
        {url && <a className="btn btn-soft press" href={url} target="_blank" rel="noreferrer noopener"><Icon name="link" size={19} />Booking page</a>}
        {email && <a className="btn btn-soft press" href={`mailto:${email}?subject=${encodeURIComponent(book.title)}&body=${encodeURIComponent(msg ?? '')}`}><Icon name="send" size={19} />Email</a>}
        {msg && <a className="btn btn-soft press" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer noopener"><Icon name="chat" size={19} />WhatsApp text</a>}
      </div>
      {!phone && !url && !email && <div className="mt-3"><Note kind="warn">No phone number or booking page found yet for this one.</Note></div>}

      <p className="font-bold mt-5 mb-2">Status</p>
      <BookStatusPicker id={id} book={book} />
      {assign && people.length > 0 && (
        <div className="mt-4">
          <p className="font-bold mb-2">Who books this?</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Who books this">
            {people.map((p) => <button key={p.key} type="button" role="radio" aria-checked={(state?.who ?? book.who) === p.key} aria-pressed={(state?.who ?? book.who) === p.key} className="chip press" onClick={() => setBookState(id, { who: p.key })} data-testid={`who-${p.key}`}>{p.name}</button>)}
            <button type="button" role="radio" aria-checked={(state?.who ?? book.who) === 'friend'} aria-pressed={(state?.who ?? book.who) === 'friend'} className="chip press" onClick={() => setBookState(id, { who: 'friend' })}>The booking friend</button>
          </div>
        </div>
      )}
      <label className="block mt-3">
        <span className="font-semibold">{assign ? 'Note' : 'Note for Dru'}</span>
        <textarea className="field mt-1" rows={2} value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if ((state?.note ?? '') !== note.trim()) setBookState(id, { note: note.trim() || undefined }) }} placeholder="Time confirmed, deposit asked, name given" maxLength={400} data-testid="task-note" />
      </label>

      <div className="card px-4 py-1 mt-5">
        <Fact label="How">{book.how}</Fact>
        <Fact label="How far ahead">{book.ahead}</Fact>
        <Fact label="Deposit">{book.deposit}</Fact>
        <Fact label="Cancellation">{book.cancel}</Fact>
        {book.ask?.length ? <Fact label="Ask them"><ul className="list-disc pl-5">{book.ask.map((a) => <li key={a}>{a}</li>)}</ul></Fact> : null}
        {rest && <Fact label={rest.name}>{[rest.village, rest.hours, rest.bookHow].filter(Boolean).join('. ')}</Fact>}
      </div>
      <Tbc items={rest?.tbc} />
      <div className="mt-4 space-y-2.5">
        {fr && <CopyBlock label="Say it in French" text={fr} lang="fr" />}
        {en && <CopyBlock label="Say it in English" text={en} />}
      </div>
      <Sources src={(book.src ?? rest?.src)?.filter((s) => s.u)} checked={rest?.checked} />
    </Sheet>
  )
}
