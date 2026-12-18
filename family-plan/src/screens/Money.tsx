import { useMemo, useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { buzz, toast } from '../lib/bus'
import { budgetTotals, eur, settleUp } from '../lib/money'
import { memberName, useBookings, useGuides, useNow, usePeople, useTrip } from '../lib/select'
import { ago, shortDate } from '../lib/time'
import { isAdmin } from '../sync/permissions'
import { patch, put, remove, uid, useDocs, useMe } from '../sync/store'
import type { Book, BookStatus, Cost, Expense } from '../sync/types'
import { Fact, StatusTag } from '../ui/bits'
import { Chip, Empty, Icon, Note, PageHead, Section, Seg, Sheet, Sources, Toggle } from '../ui/kit'
import { FriendLink } from './Eat'
import { TaskSheet } from './Friend'
import { tr } from '../i18n'

const CAT_LABEL: Record<string, string> = { house: tr('Chalet'), car: tr('Car'), passes: tr('Ski passes'), rental: tr('Rental'), lessons: tr('Lessons'), lunches: tr('Lunches'), dinners: tr('Dinners out'), spa: tr('Spa'), activities: tr('Activities'), tolls: tr('Tolls'), fuel: tr('Fuel'), parking: tr('Parking'), apres: tr('Après'), taxi: tr('Taxis') }
const COST_STATUS: Record<Cost['status'], string> = { paid: tr('Paid'), topay: tr('To pay'), tbc: tr('To confirm') }

export function Money() {
  const search = useSearch()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const [seg, setSeg] = useState<'budget' | 'split' | 'book'>(() => (q.get('seg') as any) || 'budget')
  return (
    <div data-testid="money">
      <PageHead title={tr('Money')} sub={seg === 'budget' ? tr('What is paid, what is left, and what waits for the money to land.') : undefined} />
      <div className="px-4 mt-1"><Seg label={tr('Section')} value={seg} onChange={setSeg} options={[{ v: 'budget', t: tr('Budget') }, { v: 'split', t: tr('Split') }, { v: 'book', t: tr('Bookings') }]} /></div>
      {seg === 'budget' && <Budget />}
      {seg === 'split' && <Split />}
      {seg === 'book' && <Bookings />}
    </div>
  )
}

export function BookPage() {
  const [, go] = useLocation()
  return (
    <div data-testid="book-page">
      <PageHead title={tr('Book')} sub={tr('Everything that needs a call or a click, with who does it and by when.')} back={() => go('/')} />
      <Bookings />
    </div>
  )
}

// ---------- budget ----------

function Budget() {
  const trip = useTrip()
  const me = useMe()
  const docs = useDocs<Cost>('cost')
  const [, go] = useLocation()
  const [edit, setEdit] = useState<string | null>(null)
  const admin = isAdmin(me)
  const landed = trip?.moneyLanded ?? false
  const costs = useMemo(() => docs.map((d) => ({ ...d.data, id: d.id })), [docs])
  const t = useMemo(() => budgetTotals(costs, landed), [costs, landed])
  const cur = costs.find((c) => c.id === edit)
  const groups = useMemo(() => {
    const g = new Map<string, typeof costs>()
    for (const c of costs) g.set(c.cat, [...(g.get(c.cat) ?? []), c])
    return [...g.entries()]
  }, [costs])

  return (
    <>
      <div className="mx-4 mt-4 card p-4" data-testid="budget-totals">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
          <div><p className="text-ink2 font-semibold text-[0.94rem]">{tr('Paid')}</p><p className="num font-bold text-[1.45rem]" data-testid="total-paid">{eur(t.paid)}</p></div>
          <div><p className="text-ink2 font-semibold text-[0.94rem]">{tr('Still to pay')}</p><p className="num font-bold text-[1.45rem]" data-testid="total-topay">{eur(t.toPay)}</p></div>
          <div><p className="text-ink2 font-semibold text-[0.94rem]">{tr('Needs the money')}</p><p className="num font-bold text-[1.45rem]" data-testid="total-waiting">{eur(t.waiting)}</p></div>
          <div><p className="text-ink2 font-semibold text-[0.94rem]">{tr('To confirm')}</p><p className="num font-bold text-[1.45rem]" data-testid="total-tbc">{eur(t.tbc)}</p></div>
        </div>
        <p className="mt-3 font-semibold"><span className="num">{t.unknown}</span> {tr('more lines have no figure yet.')}</p>
        <p className="text-ink2 text-[0.94rem] mt-1">{tr('Only known figures are added up. Nothing is guessed.')}</p>
      </div>

      <div className="mx-4 mt-3 card px-4" data-testid="money-landed">
        {admin
          ? <Toggle on={landed} onChange={(v) => { patch('trip', { moneyLanded: v }); buzz(10); toast(v ? tr('Money has landed. Dinners out are go.') : tr('Back to waiting for the money.'), 'ok') }} label={tr('The money has landed')} sub={landed ? tr('Dinners out and extras count as to pay.') : tr('Dinners out and extras wait. Book free cancellation only.')} />
          : <div className="py-3.5 flex items-center gap-3"><Icon name={landed ? 'check' : 'clock'} className={landed ? 'text-pine' : 'text-warn'} /><div><p className="font-semibold">{landed ? tr('The money has landed') : tr('Waiting for the money to land')}</p><p className="text-ink2 text-[0.94rem]">{landed ? tr('Dinners out and extras are go.') : tr('Dinners out and extras wait. Dru flips this switch.')}</p></div></div>}
      </div>
      {!landed && (
        <button type="button" className="press mx-4 mt-3 w-[calc(100%-2rem)] text-left rounded-2xl bg-warnsoft text-warn px-3.5 py-3 flex gap-2.5 items-center" onClick={() => go('/advisor?tab=cuts')} data-testid="open-cuts">
          <Icon name="warn" size={20} className="shrink-0" /><span className="flex-1"><span className="font-bold">{tr('See what to cut or swap')}</span> {tr('if it does not land in time.')}</span><Icon name="right" size={20} className="shrink-0" />
        </button>
      )}

      {groups.map(([cat, list]) => (
        <Section key={cat} title={CAT_LABEL[cat] ?? cat}>
          <ul className="mx-4 card divide-y divide-line">
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" className="press-row w-full text-left px-4 py-3 flex items-start gap-3" onClick={() => setEdit(c.id)} data-testid={`cost-${c.id.slice(5)}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{c.label}</span>
                    {c.note && <span className="block text-ink2 text-[0.94rem] clamp2">{c.note}</span>}
                    <span className="flex flex-wrap gap-1.5 mt-1.5">
                      <span className={`tag ${c.status === 'paid' ? 'tag-pine' : c.status === 'tbc' ? 'tag-warn' : 'tag-wood'}`}>{COST_STATUS[c.status]}</span>
                      {c.money && !landed && <span className="tag tag-warn">{tr('Waits for the money')}</span>}
                      {c.optional && <span className="tag">{tr('Optional')}</span>}
                    </span>
                  </span>
                  <span className="num font-bold text-[1.08rem] text-right shrink-0">{c.amount != null ? eur(c.amount) : c.min != null && c.max != null ? tr('{0} to {1}', { 0: eur(c.min), 1: eur(c.max) }) : tr('To confirm')}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ))}
      {admin && <div className="mx-4 mt-4"><button type="button" className="btn btn-soft press w-full" onClick={() => { const id = `cost:${uid(8)}`; put<Cost>(id, { label: tr('New line'), cat: 'activities', amount: null, status: 'tbc' }); setEdit(id) }} data-testid="cost-add"><Icon name="plus" size={19} />{tr('Add a line')}</button></div>}
      {cur && <CostSheet cost={cur} admin={admin} onClose={() => setEdit(null)} />}
    </>
  )
}

function CostSheet({ cost, admin, onClose }: { cost: Cost & { id: string }; admin: boolean; onClose: () => void }) {
  const [label, setLabel] = useState(cost.label)
  const [amount, setAmount] = useState(cost.amount != null ? String(cost.amount) : '')
  const [status, setStatus] = useState(cost.status)
  const [money, setMoney] = useState(!!cost.money)
  const { id, ...rest } = cost
  return (
    <Sheet open onClose={onClose} title={cost.label}>
      <div className="card px-4 py-1">
        <Fact label={tr('Figure')}>{cost.amount != null ? eur(cost.amount) : cost.min != null && cost.max != null ? tr('Between {0} and {1}, from published prices', { 0: eur(cost.min), 1: eur(cost.max) }) : tr('Not known yet')}</Fact>
        <Fact label={tr('Note')}>{cost.note}</Fact>
      </div>
      <Sources src={cost.src?.filter((s) => s.u)} />
      {admin ? (
        <div className="mt-5 space-y-3.5">
          <label className="block"><span className="font-bold">{tr('Label')}</span><input className="field mt-1.5" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} /></label>
          <label className="block"><span className="font-bold">{tr('Amount in EUR')}</span><input className="field mt-1.5 num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} placeholder={tr('Leave empty if not known')} data-testid="cost-amount" /></label>
          <div><p className="font-bold mb-2">{tr('Status')}</p><div className="flex flex-wrap gap-2">{(['paid', 'topay', 'tbc'] as const).map((s) => <Chip key={s} on={status === s} onClick={() => setStatus(s)}>{COST_STATUS[s]}</Chip>)}</div></div>
          <Toggle on={money} onChange={setMoney} label={tr('Depends on the money landing')} />
          <button type="button" className="btn btn-pine press w-full" data-testid="cost-save"
            onClick={() => { const n = amount.trim() === '' ? null : Number(amount); if (n != null && !(n >= 0)) { toast(tr('Type a number, like 120 or 86.50.'), 'warn'); return } put<Cost>(id, { ...rest, label: label.trim() || cost.label, amount: n, status, money }); toast(tr('Saved.'), 'ok'); onClose() }}>{tr('Save')}</button>
          <button type="button" className="btn btn-danger press w-full" onClick={() => { remove(id); onClose() }}><Icon name="trash" size={18} />{tr('Delete this line')}</button>
        </div>
      ) : <div className="mt-4"><Note>{tr('Dru keeps the budget. Add what you paid under Split.')}</Note></div>}
    </Sheet>
  )
}

// ---------- split ----------

function Split() {
  const me = useMe()
  const people = usePeople().filter((p) => !p.dog)
  const docs = useDocs<Expense>('exp')
  const [add, setAdd] = useState(false)
  const list = useMemo(() => [...docs].sort((a, b) => b.data.at.localeCompare(a.data.at)), [docs])
  const { balance, transfers } = useMemo(() => settleUp(list.map((d) => d.data)), [list])
  const name = (k: string) => people.find((p) => p.key === k)?.name ?? k
  const total = list.reduce((s, d) => s + d.data.amount, 0)
  return (
    <>
      <div className="mx-4 mt-4"><button type="button" className="btn btn-pine press w-full" onClick={() => setAdd(true)} data-testid="exp-add"><Icon name="plus" size={20} />{tr('Add what you paid')}</button></div>
      <Section title={tr('Settle up')}>
        {transfers.length === 0
          ? <p className="px-4 text-ink2">{list.length ? tr('All square. Nobody owes anything.') : tr('Add a shared cost and the app works out who owes whom.')}</p>
          : (
            <ul className="mx-4 card divide-y divide-line" data-testid="transfers">
              {transfers.map((t) => (
                <li key={t.from + t.to} className="px-4 py-3.5 flex items-center gap-3" data-testid="transfer">
                  <span className="flex-1"><span className="font-bold">{name(t.from)}</span> {tr('pays')} <span className="font-bold">{name(t.to)}</span></span>
                  <span className="num font-bold text-[1.15rem]">{eur(t.amount)}</span>
                </li>
              ))}
            </ul>
          )}
      </Section>
      {list.length > 0 && (
        <Section title={tr('Balances')}>
          <ul className="mx-4 card divide-y divide-line">
            {people.filter((p) => balance[p.key] != null).map((p) => (
              <li key={p.key} className="px-4 py-3 flex items-center gap-3">
                <span className="flex-1 font-semibold">{p.name}</span>
                <span className={`num font-bold ${balance[p.key] < 0 ? 'text-danger' : 'text-pine'}`}>{balance[p.key] < 0 ? tr('owes {0}', { 0: eur(-balance[p.key]) }) : balance[p.key] > 0 ? tr('is owed {0}', { 0: eur(balance[p.key]) }) : tr('square')}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={tr('Shared costs')} right={list.length ? <span className="tag num">{eur(total)}</span> : undefined}>
        {list.length === 0 && <Empty icon="euro" title={tr('Nothing shared yet')} />}
        <ul className="mx-4 space-y-2.5">
          {list.map((d) => (
            <li key={d.id} className="card p-4" data-testid="expense">
              <div className="flex items-start gap-3">
                <span className="flex-1 min-w-0"><span className="block font-bold">{d.data.label}</span><span className="block text-ink2 text-[0.95rem]">{name(d.data.paidBy)} {tr('paid, split between')} {d.data.split.map(name).join(', ')}</span><span className="block text-ink2 text-[0.9rem]">{tr('Added by')} {memberName(d.data.by)}, {ago(d.data.at)}</span></span>
                <span className="num font-bold text-[1.12rem]">{eur(d.data.amount)}</span>
              </div>
              {(d.data.by === me?.id || isAdmin(me)) && <button type="button" className="press text-[0.94rem] underline text-ink2 min-h-[2.5rem]" onClick={() => remove(d.id)}>{tr('Delete')}</button>}
            </li>
          ))}
        </ul>
      </Section>
      {add && <ExpenseSheet onClose={() => setAdd(false)} />}
    </>
  )
}

function ExpenseSheet({ onClose }: { onClose: () => void }) {
  const me = useMe()
  const people = usePeople().filter((p) => !p.dog)
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState(me?.person ?? people[0]?.key ?? '')
  const [split, setSplit] = useState<string[]>(people.map((p) => p.key))
  const n = Number(amount)
  const ok = label.trim() && n > 0 && paidBy && split.length > 0
  return (
    <Sheet open onClose={onClose} title={tr('Add a shared cost')}>
      <label className="block"><span className="font-bold">{tr('What was it?')}</span><input className="field mt-1.5" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={tr('Supermarket in Bozel')} maxLength={80} data-testid="exp-label" /></label>
      <label className="block mt-3.5"><span className="font-bold">{tr('Amount in EUR')}</span><input className="field mt-1.5 num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(',', '.'))} placeholder="0.00" data-testid="exp-amount" /></label>
      <p className="font-bold mt-3.5 mb-2">{tr('Who paid?')}</p>
      <div className="flex flex-wrap gap-2" role="radiogroup">{people.map((p) => <Chip key={p.key} on={paidBy === p.key} onClick={() => setPaidBy(p.key)}>{p.name}</Chip>)}</div>
      <p className="font-bold mt-3.5 mb-2">{tr('Split between')}</p>
      <div className="flex flex-wrap gap-2">{people.map((p) => <Chip key={p.key} on={split.includes(p.key)} onClick={() => setSplit((s) => (s.includes(p.key) ? s.filter((x) => x !== p.key) : [...s, p.key]))}>{p.name}</Chip>)}</div>
      {ok ? <p className="text-ink2 mt-3 num">{eur(n / split.length, 2)} {tr('each')}</p> : null}
      <button type="button" className="btn btn-pine press w-full mt-4" disabled={!ok} data-testid="exp-save"
        onClick={() => { put<Expense>(`exp:${uid()}`, { label: label.trim(), amount: Math.round(n * 100) / 100, paidBy, split, by: me?.id ?? '', at: new Date().toISOString() }); buzz(10); toast(tr('Added.'), 'ok'); onClose() }}>{tr('Add')}</button>
    </Sheet>
  )
}

// ---------- booking tracker ----------

const BOOK_ICON: Record<Book['cat'], string> = { stay: 'home', car: 'car', passes: 'gondola', rental: 'ski', lesson: 'lesson', lunch: 'eat', dinner: 'dinner', spa: 'waves', activity: 'star', taxi: 'car' }

export function Bookings() {
  const me = useMe()
  const now = useNow()
  const people = usePeople()
  const all = useBookings()
  const guides = useGuides('bookhow')
  const [f, setF] = useState<'todo' | 'all' | 'mine' | 'tables' | 'late'>('todo')
  const [open, setOpen] = useState<string | null>(null)
  const [how, setHow] = useState<string | null>(null)
  const status = (t: (typeof all)[number]): BookStatus => t.state?.status ?? t.book.status ?? 'tobook'
  const isOpen = (t: (typeof all)[number]) => ['tobook', 'requested'].includes(status(t))
  const late = (t: (typeof all)[number]) => isOpen(t) && !!t.book.deadline && t.book.deadline < now.date
  const who = (t: (typeof all)[number]) => t.state?.who ?? t.book.who
  const list = all.filter((t) => (f === 'todo' ? isOpen(t) : f === 'mine' ? isOpen(t) && who(t) === me?.person : f === 'tables' ? t.book.cat === 'lunch' || t.book.cat === 'dinner' : f === 'late' ? late(t) : true))
  const cur = all.find((t) => t.id === open)
  const counts = { todo: all.filter(isOpen).length, late: all.filter(late).length, done: all.filter((t) => ['confirmed', 'paid'].includes(status(t))).length }
  const g = guides.find((x) => x.id === how)

  return (
    <>
      <div className="mx-4 mt-4 card p-4 grid grid-cols-3 text-center" data-testid="book-counts">
        <div><p className="num font-bold text-[1.6rem]" data-testid="count-todo">{counts.todo}</p><p className="text-ink2 font-semibold text-[0.92rem]">{tr('still open')}</p></div>
        <div><p className={`num font-bold text-[1.6rem] ${counts.late ? 'text-danger' : ''}`}>{counts.late}</p><p className="text-ink2 font-semibold text-[0.92rem]">{tr('past deadline')}</p></div>
        <div><p className="num font-bold text-[1.6rem] text-pine" data-testid="count-done">{counts.done}</p><p className="text-ink2 font-semibold text-[0.92rem]">{tr('confirmed')}</p></div>
      </div>
      <div className="hscroll noscroll mt-3" role="tablist" aria-label={tr('Show')}>
        <Chip on={f === 'todo'} onClick={() => setF('todo')}>{tr('To do')}</Chip>
        <Chip on={f === 'late'} onClick={() => setF('late')}>{tr('Past deadline')}</Chip>
        <Chip on={f === 'mine'} onClick={() => setF('mine')}>{tr('Mine')}</Chip>
        <Chip on={f === 'tables'} onClick={() => setF('tables')}>{tr('Restaurants')}</Chip>
        <Chip on={f === 'all'} onClick={() => setF('all')}>{tr('Everything')}</Chip>
      </div>
      {list.length === 0 && <Empty icon="calcheck" title={f === 'mine' ? tr('Nothing with your name on it') : tr('Nothing here')}>{f === 'todo' ? tr('Everything is booked.') : tr('Try another filter.')}</Empty>}
      <ul className="px-4 mt-3 space-y-2.5">
        {list.map((t) => (
          <li key={t.id}>
            <button type="button" className="press card w-full text-left p-4 flex items-start gap-3" onClick={() => setOpen(t.id)} data-testid={`book-${t.id}`}>
              <span className="grid place-items-center w-11 h-11 rounded-2xl bg-surface2 text-pine shrink-0"><Icon name={BOOK_ICON[t.book.cat] ?? 'calcheck'} /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold leading-snug">{t.book.title}</span>
                <span className="block text-ink2 text-[0.95rem] num">{t.book.date ? shortDate(t.book.date) : ''}{t.book.time ? `, ${t.book.time}` : ''}</span>
                <span className="flex flex-wrap gap-1.5 mt-1.5">
                  <StatusTag status={status(t)} />
                  {t.book.deadline && isOpen(t) && <span className={`tag ${late(t) ? '!bg-danger !text-white' : t.book.deadline === now.date ? 'tag-warn' : ''}`}>{late(t) ? tr('Was due') : tr('By')} {shortDate(t.book.deadline)}</span>}
                  {who(t) && <span className="tag"><Icon name="user" size={13} />{who(t) === 'friend' ? tr('Booking friend') : people.find((p) => p.key === who(t))?.name ?? who(t)}</span>}
                  {t.book.money && <span className="tag tag-wood">{tr('Needs the money')}</span>}
                  {t.book.friend && <span className="tag">{tr('Friend can book')}</span>}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Section title={tr('How to book each thing')}>
        <ul className="mx-4 card divide-y divide-line">
          {guides.map((x) => (
            <li key={x.id}><button type="button" className="press-row w-full flex items-center gap-3 px-4 py-3.5 text-left min-h-[3.6rem]" onClick={() => setHow(x.id)} data-testid={`how-${x.id.slice(14)}`}><span className="flex-1 font-semibold">{x.title}</span><Icon name="right" className="text-ink2" /></button></li>
          ))}
        </ul>
      </Section>
      {isAdmin(me) && <div className="mx-4"><FriendLink /></div>}

      {cur && <AdminTask id={cur.id} book={cur.book} who={who(cur)} onClose={() => setOpen(null)} />}
      {g && (
        <Sheet open onClose={() => setHow(null)} title={tr('How to book: {0}', { 0: g.title })}>
          <div className="card px-4 py-1">
            <Fact label={tr('How')}>{g.how}</Fact>
            <Fact label={tr('How far ahead')}>{g.ahead}</Fact>
            <Fact label={tr('Deposit')}>{g.deposit}</Fact>
            <Fact label={tr('Cancellation')}>{g.cancel}</Fact>
            <Fact label={tr('What to say')}>{g.say}</Fact>
            <Fact label={tr('In French')}><span lang="fr">{g.fr}</span></Fact>
          </div>
          <Sources src={g.src} checked={g.checked} />
        </Sheet>
      )}
    </>
  )
}

function AdminTask({ id, book, onClose }: { id: string; book: Book; who?: string; onClose: () => void }) {
  return <TaskSheet id={id} book={book} onClose={onClose} assign />
}
