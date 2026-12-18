import qrcode from 'qrcode-generator'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearch } from 'wouter'
import { buzz, toast } from '../lib/bus'
import { uploadPhoto, usePhoto } from '../lib/photos'
import { memberColor, memberName, useDays, useMembers, useNow, usePeople, type MemberK } from '../lib/select'
import { copyText, shareText } from '../lib/share'
import { ago, clock, shortDate } from '../lib/time'
import { api, type Invite } from '../sync/backend'
import { isAdmin } from '../sync/permissions'
import { getData, patch, put, remove, saveProfile, slotSuffix, token, uid, useApp, useData, useDocs, useMe } from '../sync/store'
import type { Day } from '../sync/types'
import { MemberAvatar } from '../ui/bits'
import { Avatar, Chip, Empty, Icon, Note, PageHead, Section, Seg, Sheet } from '../ui/kit'
import { DriverPicker } from './DayParts'
import { FriendLink } from './Eat'
import { COLORS } from './Join'
import { tr } from '../i18n'

interface Msg { ch: string; body: string; photo?: string; by: string; at: string }
const REACTIONS = ['👍', '❤️', '😂', '🎿', '✅', '🙏']
const STATUSES = [tr('Driving'), tr('With Mum'), tr('With Aston'), tr('On the slopes'), tr('At lunch'), tr('At the chalet')]

export function QR({ text, size = 232 }: { text: string; size?: number }) {
  const { d, n } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const count = qr.getModuleCount()
    let path = ''
    for (let r = 0; r < count; r++) for (let c = 0; c < count; c++) if (qr.isDark(r, c)) path += tr('M{0} {1}h1v1h-1z', { 0: c + 3, 1: r + 3 })
    return { d: path, n: count + 6 }
  }, [text])
  return <svg viewBox={`0 0 ${n} ${n}`} width={size} height={size} role="img" aria-label={tr('QR code for the link')} style={{ background: '#fff', borderRadius: 14 }} shapeRendering="crispEdges" data-testid="qr"><path d={d} fill="#000" /></svg>
}

export function Family() {
  const search = useSearch()
  const q = useMemo(() => new URLSearchParams(search), [search])
  const [seg, setSeg] = useState<'people' | 'chat'>(() => (q.get('seg') === 'chat' || q.get('ch') ? 'chat' : 'people'))
  return (
    <div data-testid="family">
      <PageHead title={tr('Family')} photo={seg === 'chat' ? undefined : 'fireworks'} sub={seg === 'chat' ? undefined : tr('Who is in, who is where, and the link to bring someone else in.')} />
      <div className="px-4 mt-1"><Seg label={tr('Section')} value={seg} onChange={setSeg} options={[{ v: 'people', t: tr('People') }, { v: 'chat', t: 'Chat' }]} /></div>
      {seg === 'people' ? <People /> : <Chat initial={q.get('ch') ?? undefined} />}
    </div>
  )
}

// ---------- people, presence, invites ----------

function People() {
  const me = useMe()
  const app = useApp()
  const members = useMembers()
  const people = usePeople()
  const now = useNow()
  const days = useDays()
  const status = useDocs<{ text: string; at: string }>('status')
  const ticks = useDocs<{ done: boolean; by: string; at: string }>('tick')
  const [edit, setEdit] = useState(false)
  const admin = isAdmin(me)
  const st = useMemo(() => new Map(status.map((s) => [s.id.slice(7), s.data])), [status])
  const mine = me ? st.get(me.id)?.text : undefined
  const titles = useMemo(() => new Map(days.flatMap((d) => d.blocks.map((b) => [b.id, b.title] as const))), [days])
  const recent = useMemo(() => ticks.filter((t) => t.data.done).sort((a, b) => b.data.at.localeCompare(a.data.at)).slice(0, 6), [ticks])
  const today = days.find((d) => d.date === now.date) ?? days[0]
  const setStatus = (text: string) => { if (!me) return; patch(`status:${me.id}`, { text: mine === text ? '' : text, at: new Date().toISOString() }); buzz(8) }
  const family = members.filter((m) => m.role !== 'friend')
  const friends = members.filter((m) => m.role === 'friend')

  return (
    <>
      <Section title={tr('Where are you?')}>
        <div className="hscroll noscroll" role="radiogroup" aria-label={tr('My status')}>
          {STATUSES.map((s) => <Chip key={s} on={mine === s} onClick={() => setStatus(s)}>{s}</Chip>)}
        </div>
        <div className="mx-4 mt-3">
          <button type="button" className="btn btn-soft press w-full" data-testid="share-where" onClick={() => {
            if (!me || !navigator.geolocation) { toast(tr('This phone cannot share its position.'), 'warn'); return }
            navigator.geolocation.getCurrentPosition((pos) => {
              const { latitude: la, longitude: lo } = pos.coords
              put(`msg:${uid()}`, { ch: 'general', body: `${tr('I am here')}: https://maps.google.com/?q=${la.toFixed(5)},${lo.toFixed(5)}`, by: me.id, at: new Date().toISOString() })
              toast(tr('Sent to the family chat.'), 'ok')
            }, () => toast(tr('Allow location for this app, then try again.'), 'warn'), { enableHighAccuracy: true, timeout: 15000 })
          }}><Icon name="map" size={19} />{tr('Share where I am now')}</button>
        </div>
      </Section>

      <Section title={tr('In the trip {0}', { 0: family.length })} right={<span className="tag num">{family.filter((m) => app.presence.includes(m.id)).length} {tr('online')}</span>}>
        <ul className="mx-4 card divide-y divide-line overflow-hidden">
          {family.map((m) => <MemberRow key={m.id} m={m} online={app.presence.includes(m.id)} status={st.get(m.id)} person={people.find((p) => p.key === m.person)?.name} admin={admin} self={m.id === me?.id} onEdit={() => setEdit(true)} />)}
        </ul>
        {friends.length > 0 && (
          <>
            <p className="px-4 mt-4 mb-2 font-bold">{tr('Booking helpers')}</p>
            <ul className="mx-4 card divide-y divide-line overflow-hidden">
              {friends.map((m) => <MemberRow key={m.id} m={m} online={false} admin={admin} self={false} onEdit={() => {}} />)}
            </ul>
          </>
        )}
      </Section>

      {today && <div className="mx-4 mt-6 card p-4"><DriverPicker date={today.date} /></div>}

      <Section title={tr('Just ticked')}>
        {recent.length === 0
          ? <p className="px-4 text-ink2">{tr('Nothing ticked yet. Tick a step on Today and it shows here for everyone.')}</p>
          : (
            <ul className="mx-4 card divide-y divide-line">
              {recent.map((t) => (
                <li key={t.id} className="px-4 py-3 flex items-center gap-3">
                  <MemberAvatar id={t.data.by} name={memberName(t.data.by) === tr('You') ? me?.name ?? '?' : memberName(t.data.by)} color={memberColor(t.data.by)} size={34} />
                  <span className="min-w-0 flex-1"><span className="block font-semibold truncate">{titles.get(t.id.slice(5)) ?? tr('A step')}</span><span className="block text-ink2 text-[0.94rem]">{memberName(t.data.by)}, {ago(t.data.at)}</span></span>
                  <Icon name="check" className="text-pine" stroke={3} />
                </li>
              ))}
            </ul>
          )}
      </Section>

      <Section title={tr('Bring someone in')}><InviteCard /></Section>
      {admin && <div className="mx-4"><FriendLink /></div>}
      {admin && <Section title={tr('Invite codes')}><Invites /></Section>}
      {edit && <ProfileSheet onClose={() => setEdit(false)} />}
    </>
  )
}

function MemberRow({ m, online, status, person, admin, self, onEdit }: { m: MemberK; online: boolean; status?: { text: string; at: string }; person?: string; admin: boolean; self: boolean; onEdit: () => void }) {
  const [open, setOpen] = useState(false)
  const act = async (action: 'remove' | 'role', role?: string) => {
    try { await api.memberAdmin(token(), m.id, action, role); toast(action === 'remove' ? tr('{0} was removed.', { 0: m.name }) : tr('{0} is now {1}.', { 0: m.name, 1: role === 'admin' ? tr('an admin') : tr('family') }), 'ok') } catch { toast(tr('That did not work. Check the signal.'), 'warn') }
    setOpen(false)
  }
  return (
    <li className="px-4 py-3" data-testid={`member-${m.name}`}>
      <div className="flex items-center gap-3">
        <MemberAvatar id={m.id} name={m.name} color={m.color} size={44} ring={online} />
        <span className="min-w-0 flex-1">
          <span className="block font-bold">{m.name}{self ? ` (${tr('You').toLowerCase()})` : ''}</span>
          <span className="block text-ink2 text-[0.94rem]">{[m.role === 'admin' ? tr('Admin') : m.role === 'friend' ? tr('Bookings only') : person ?? tr('Family'), online ? 'online' : ''].filter(Boolean).join(', ')}</span>
          {status?.text && <span className="tag tag-pine mt-1">{status.text}, {ago(status.at)}</span>}
        </span>
        {self && <button type="button" className="btn btn-soft press !min-h-[2.75rem]" onClick={onEdit} data-testid="edit-profile"><Icon name="edit" size={18} />{tr('Edit')}</button>}
        {admin && !self && <button type="button" className="btn btn-soft press !min-h-[2.75rem] !px-3" aria-label={tr('Manage {0}', { 0: m.name })} onClick={() => setOpen((o) => !o)}><Icon name="dots" /></button>}
      </div>
      {open && (
        <div className="flex flex-wrap gap-2 mt-3">
          {m.role === 'family' && <button type="button" className="btn btn-line press" onClick={() => void act('role', 'admin')}>{tr('Make admin')}</button>}
          {m.role === 'admin' && <button type="button" className="btn btn-line press" onClick={() => void act('role', 'family')}>{tr('Make family')}</button>}
          <button type="button" className="btn btn-danger press" onClick={() => void act('remove')}>{tr('Remove from the trip')}</button>
        </div>
      )}
    </li>
  )
}

function ProfileSheet({ onClose }: { onClose: () => void }) {
  const me = useMe()!
  const people = usePeople().filter((p) => !p.dog)
  const [name, setName] = useState(me.name)
  const [color, setColor] = useState(me.color)
  const [person, setPerson] = useState<string | null>(me.person)
  const [busy, setBusy] = useState(false)
  const mine = useData<{ photo?: string }>(`status:${me.id}`)
  const photoUrl = usePhoto(mine?.photo)
  const pick = useRef<HTMLInputElement>(null)
  const [sending, setSending] = useState(false)
  const onPick = async (f?: File) => {
    if (!f) return
    setSending(true)
    try {
      const id = await uploadPhoto(f, 360)
      patch(`status:${me.id}`, { photo: id, at: new Date().toISOString() })
      toast(tr('Your photo is in.'), 'ok')
    } catch { toast(tr('The photo did not upload. Try again when you have signal.'), 'warn') }
    setSending(false)
  }
  return (
    <Sheet open onClose={onClose} title={tr('Your profile')}>
      <div className="flex items-center gap-4 mb-4">
        <Avatar name={name || me.name} color={color} size={84} photo={photoUrl} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-soft press" disabled={sending} onClick={() => pick.current?.click()} data-testid="profile-photo"><Icon name="camera" size={19} />{sending ? tr('Sending') : mine?.photo ? tr('Change photo') : tr('Add your photo')}</button>
          {mine?.photo && <button type="button" className="btn btn-line press" onClick={() => patch(`status:${me.id}`, { photo: undefined, at: new Date().toISOString() })}>{tr('Remove')}</button>}
        </div>
        <input ref={pick} type="file" accept="image/*" className="hidden" onChange={(e) => { void onPick(e.target.files?.[0]); e.target.value = '' }} data-testid="profile-file" />
      </div>
      <label className="block"><span className="font-bold">{tr('Name')}</span><input className="field mt-1.5" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} data-testid="profile-name" /></label>
      <p className="font-bold mt-4">{tr('Colour')}</p>
      <div className="flex flex-wrap gap-2.5 mt-2">
        {COLORS.map((c) => <button key={c} type="button" aria-label={tr('Colour {0}', { 0: c })} aria-pressed={color === c} onClick={() => setColor(c)} className="press w-12 h-12 rounded-full grid place-items-center" style={{ background: c, boxShadow: color === c ? '0 0 0 3px var(--bg), 0 0 0 6px var(--ink)' : undefined }}>{color === c && <Icon name="check" size={22} stroke={3} className="text-white" />}</button>)}
      </div>
      <p className="font-bold mt-4">{tr('Which one are you?')}</p>
      <div className="flex flex-wrap gap-2 mt-2">
        {people.map((p) => <Chip key={p.key} on={person === p.key} onClick={() => setPerson(person === p.key ? null : p.key)}>{p.name}</Chip>)}
      </div>
      <button type="button" className="btn btn-pine press w-full mt-5" disabled={busy || !name.trim()} data-testid="profile-save"
        onClick={async () => { setBusy(true); try { await saveProfile(name.trim(), color, person); toast(tr('Profile saved.'), 'ok'); onClose() } catch { toast(tr('No signal. Try again when you have some.'), 'warn') } setBusy(false) }}>{tr('Save')}</button>
    </Sheet>
  )
}

function InviteCard() {
  const me = useMe()
  const admin = isAdmin(me)
  const [code, setCode] = useState(() => localStorage.getItem('bozel-family-code') ?? '')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (code || !admin) return
    setBusy(true)
    api.invites(token()).then(async (list) => {
      const have = list.find((i) => i.role === 'family' && !i.revoked && (i.max == null || i.uses < i.max))
      const c = have?.code ?? (await api.inviteCreate(token(), 'family', tr('Family'), 8)).code
      localStorage.setItem('bozel-family-code', c)
      setCode(c)
    }).catch(() => {}).finally(() => setBusy(false))
  }, [code, admin])
  if (!code) return <p className="px-4 text-ink2">{busy ? tr('Getting the family link.') : admin ? tr('The family link shows here when you have signal.') : tr('Ask Dru for the family link, or show them the QR code on his phone.')}</p>
  const url = `${location.origin}/join/${code}${slotSuffix()}`
  return (
    <div className="mx-4 card p-4 text-center" data-testid="invite-card">
      <div className="grid place-items-center"><QR text={url} /></div>
      <p className="mt-3 font-semibold">{tr('Point a phone camera at this, or send the link.')}</p>
      <p className="mt-1 num tracking-widest text-[1.15rem] font-bold select-all" data-testid="family-code">{code}</p>
      <p className="mt-1 text-[0.94rem] text-ink2 break-all select-all" data-testid="family-url">{url}</p>
      <div className="flex gap-2 mt-3">
        <button type="button" className="btn btn-pine press flex-1" onClick={() => void shareText(tr('Join our ski week plan: {0}', { 0: url }), tr('Family Plan'))} data-testid="invite-share"><Icon name="share" size={19} />{tr('Share link')}</button>
        <button type="button" className="btn btn-soft press" onClick={() => void copyText(url, tr('Link copied.'))}><Icon name="copy" size={19} />{tr('Copy')}</button>
      </div>
      <p className="text-ink2 text-[0.94rem] mt-3">{tr('Anyone with this link can join as family. Keep it in the family chat.')}</p>
    </div>
  )
}

function Invites() {
  const [list, setList] = useState<Invite[] | null>(null)
  const [busy, setBusy] = useState(false)
  const load = () => api.invites(token()).then(setList).catch(() => setList([]))
  useEffect(() => { void load() }, [])
  const make = async (role: string, label: string, max: number | null) => {
    setBusy(true)
    try { const r = await api.inviteCreate(token(), role, label, max); await load(); void copyText(`${location.origin}/join/${r.code}`, tr('New {0} link copied.', { 0: role })) } catch { toast(tr('That did not work. Check the signal.'), 'warn') }
    setBusy(false)
  }
  if (!list) return <p className="px-4 text-ink2">{tr('Loading the codes.')}</p>
  return (
    <div className="mx-4">
      <ul className="card divide-y divide-line">
        {list.map((i) => (
          <li key={i.code} className="px-4 py-3 flex items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className={`block font-bold num tracking-wider ${i.revoked ? 'line-through opacity-60' : ''}`}>{i.code}</span>
              <span className="block text-ink2 text-[0.94rem]">{i.role === 'admin' ? tr('Admin') : i.role === 'friend' ? tr('Bookings only') : tr('Family')}{i.label ? `, ${i.label}` : ''}{tr('. Used')} {i.uses}{i.max != null ? tr(' of {0}', { 0: i.max }) : ''}{i.revoked ? '. Switched off' : ''}</span>
            </span>
            {!i.revoked && <button type="button" className="btn btn-soft press !min-h-[2.75rem] !px-3" aria-label={tr('Copy link')} onClick={() => void copyText(`${location.origin}/join/${i.code}`, tr('Link copied.'))}><Icon name="copy" size={18} /></button>}
            {!i.revoked && <button type="button" className="btn btn-danger press !min-h-[2.75rem]" onClick={async () => { await api.inviteRevoke(token(), i.code).catch(() => {}); if (localStorage.getItem('bozel-family-code') === i.code) localStorage.removeItem('bozel-family-code'); if (localStorage.getItem('bozel-friend-code') === i.code) localStorage.removeItem('bozel-friend-code'); void load() }}>{tr('Switch off')}</button>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 mt-3">
        <button type="button" className="btn btn-soft press" disabled={busy} onClick={() => void make('family', tr('Family'), 8)}><Icon name="plus" size={18} />{tr('Family link')}</button>
        <button type="button" className="btn btn-soft press" disabled={busy} onClick={() => void make('friend', tr('Booking friend'), 3)}><Icon name="plus" size={18} />{tr('Friend link')}</button>
        <button type="button" className="btn btn-soft press" disabled={busy} onClick={() => void make('admin', tr('Admin'), 1)}><Icon name="plus" size={18} />{tr('Admin link')}</button>
      </div>
      <p className="text-ink2 text-[0.94rem] mt-2">{tr('Switching a code off stops new people joining with it. People who already joined stay in.')}</p>
    </div>
  )
}

// ---------- chat ----------

function Chat({ initial }: { initial?: string }) {
  const me = useMe()
  const days = useDays()
  const now = useNow()
  const [ch, setCh] = useState(() => initial ?? 'general')
  const msgs = useDocs<Msg>('msg')
  const pins = useDocs<{ by: string; at: string }>('pin')
  const reacts = useDocs<{ e: string }>('react')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [sel, setSel] = useState<string | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  // Order by arrival at the server, so phones with slightly different clocks agree. Unsent messages go last.
  const list = useMemo(() => msgs.filter((m) => (m.data.ch || 'general') === ch).sort((a, b) => (a.rev ?? Infinity) - (b.rev ?? Infinity) || a.data.at.localeCompare(b.data.at)), [msgs, ch])
  const pinned = useMemo(() => { const ids = new Set(pins.map((p) => p.id.slice(4))); return list.filter((m) => ids.has(m.id.slice(4))) }, [pins, list])
  const byMsg = useMemo(() => {
    const m = new Map<string, { e: string; who: string }[]>()
    for (const r of reacts) { if (!r.data.e) continue; const [, mid, who] = r.id.split(':'); m.set(mid, [...(m.get(mid) ?? []), { e: r.data.e, who }]) }
    return m
  }, [reacts])
  const counts = useMemo(() => { const c = new Map<string, number>(); for (const m of msgs) c.set(m.data.ch || 'general', (c.get(m.data.ch || 'general') ?? 0) + 1); return c }, [msgs])

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [list.length, ch])

  const send = (body: string, photo?: string) => {
    const t = body.trim()
    if (!t && !photo) return
    put<Msg>(`msg:${uid()}`, { ch, body: t.slice(0, 2000), photo, by: me?.id ?? '', at: new Date().toISOString() })
    buzz(8)
  }
  const onPhoto = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try { const id = await uploadPhoto(f); send(text, id); setText('') }
    catch (e) { toast((e as Error).message === 'TOO_BIG' ? tr('That photo is too big to send.') : tr('The photo was not sent. Photos need signal.'), 'warn') }
    setBusy(false)
    if (file.current) file.current.value = ''
  }
  const react = (mid: string, e: string) => {
    if (!me) return
    const id = `react:${mid}:${me.id}`
    const cur = getData<{ e: string }>(id)?.e
    put(id, { e: cur === e ? '' : e })
    buzz(6)
  }
  const cur = list.find((m) => m.id === sel)

  return (
    <div className="mt-3">
      <div className="hscroll noscroll" role="tablist" aria-label="Chat">
        <Chip on={ch === 'general'} onClick={() => setCh('general')}>{tr('Everyone')}{counts.get('general') ? ` ${counts.get('general')}` : ''}</Chip>
        {days.map((d: Day) => <Chip key={d.date} on={ch === d.date} onClick={() => setCh(d.date)}>{shortDate(d.date).replace(/ Dec$/, '')}{d.date === now.date ? tr(', today') : ''}{counts.get(d.date) ? ` ${counts.get(d.date)}` : ''}</Chip>)}
      </div>

      {pinned.length > 0 && (
        <div className="mx-4 mt-3 space-y-2" data-testid="pinned">
          {pinned.map((m) => (
            <button key={m.id} type="button" className="press w-full text-left rounded-2xl bg-woodsoft text-wood px-3.5 py-2.5 flex gap-2 items-start" onClick={() => setSel(m.id)}>
              <Icon name="pin" size={18} className="mt-0.5 shrink-0" /><span className="min-w-0 clamp2"><span className="font-bold">{memberName(m.data.by)}: </span>{m.data.body || tr('Photo')}</span>
            </button>
          ))}
        </div>
      )}

      <div className="px-4 mt-3 space-y-2.5 pb-[5.5rem]" data-testid="chat-list" aria-live="polite">
        {list.length === 0 && <Empty icon="chat" title={ch === 'general' ? tr('Say hello') : tr('Nothing yet for {0}', { 0: shortDate(ch) })}>{tr('Photos, ideas and questions for the family go here.')}</Empty>}
        {list.map((m) => <Bubble key={m.id} id={m.id} m={m.data} mine={m.data.by === me?.id} reacts={byMsg.get(m.id.slice(4))} meId={me?.id} onOpen={() => setSel(m.id)} onReact={(e) => react(m.id.slice(4), e)} />)}
        <div ref={end} />
      </div>

      <form className="fixed z-30 left-1/2 -translate-x-1/2 w-full max-w-[34rem] px-3 pt-2 pb-2 bg-bg border-t border-line flex gap-2 items-end noprint" style={{ bottom: 'calc(4.55rem + env(safe-area-inset-bottom, 0px))' }}
        onSubmit={(e) => { e.preventDefault(); send(text); setText('') }} data-testid="chat-form">
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => void onPhoto(e.target.files?.[0])} data-testid="chat-file" />
        <button type="button" className="btn btn-soft press !px-3.5" aria-label={tr('Send a photo')} disabled={busy} onClick={() => file.current?.click()}><Icon name="camera" /></button>
        <input className="field flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={busy ? tr('Sending the photo') : ch === 'general' ? tr('Message everyone') : tr('Message about {0}', { 0: shortDate(ch).replace(/ Dec$/, '') })} enterKeyHint="send" aria-label={tr('Message')} data-testid="chat-input" maxLength={2000} />
        <button type="submit" className="btn btn-pine press !px-3.5" aria-label={tr('Send')} disabled={!text.trim()} data-testid="chat-send"><Icon name="send" /></button>
      </form>

      {cur && (
        <Sheet open onClose={() => setSel(null)} title={tr('Message')}>
          <p className="text-ink2">{memberName(cur.data.by)}, {clock(cur.data.at)}</p>
          {cur.data.body && <p className="mt-2 text-[1.06rem] select-text whitespace-pre-wrap">{cur.data.body}</p>}
          <div className="flex gap-2 mt-4" role="group" aria-label={tr('React')}>
            {REACTIONS.map((e) => <button key={e} type="button" className="press flex-1 min-h-[3.3rem] rounded-2xl bg-surface2 text-[1.5rem]" onClick={() => { react(cur.id.slice(4), e); setSel(null) }} aria-label={tr('React {0}', { 0: e })} data-testid="react-btn">{e}</button>)}
          </div>
          <div className="grid gap-2.5 mt-4">
            {cur.data.body && <button type="button" className="btn btn-soft press !justify-start" onClick={() => { void copyText(cur.data.body); setSel(null) }}><Icon name="copy" />{tr('Copy text')}</button>}
            {isAdmin(me) && (pins.some((p) => p.id === `pin:${cur.id.slice(4)}`)
              ? <button type="button" className="btn btn-soft press !justify-start" onClick={() => { remove(`pin:${cur.id.slice(4)}`); setSel(null) }}><Icon name="pin" />{tr('Unpin')}</button>
              : <button type="button" className="btn btn-soft press !justify-start" data-testid="pin-btn" onClick={() => { put(`pin:${cur.id.slice(4)}`, { by: me?.id ?? '', at: new Date().toISOString() }); setSel(null); toast(tr('Pinned for everyone.'), 'ok') }}><Icon name="pin" />{tr('Pin for everyone')}</button>)}
            {(cur.data.by === me?.id || isAdmin(me)) && <button type="button" className="btn btn-danger press !justify-start" onClick={() => { remove(cur.id); setSel(null) }}><Icon name="trash" />{tr('Delete message')}</button>}
          </div>
          {!isAdmin(me) && <div className="mt-3"><Note>{tr('Dru can pin a message so it stays at the top.')}</Note></div>}
        </Sheet>
      )}
    </div>
  )
}

function Bubble({ id, m, mine, reacts, meId, onOpen, onReact }: { id: string; m: Msg; mine: boolean; reacts?: { e: string; who: string }[]; meId?: string; onOpen: () => void; onReact: (e: string) => void }) {
  const url = usePhoto(m.photo)
  const groups = useMemo(() => { const g = new Map<string, string[]>(); for (const r of reacts ?? []) g.set(r.e, [...(g.get(r.e) ?? []), r.who]); return [...g.entries()] }, [reacts])
  const name = memberName(m.by)
  return (
    <div className={`flex gap-2 ${mine ? 'flex-row-reverse' : ''}`} data-testid="msg" data-mine={mine}>
      {!mine && <MemberAvatar id={m.by} name={name} color={memberColor(m.by)} size={34} />}
      <div className={`max-w-[82%] min-w-0 flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
        {!mine && <p className="text-[0.88rem] font-bold text-ink2 px-1">{name}</p>}
        <button type="button" onClick={onOpen} className={`press text-left rounded-[1.3rem] overflow-hidden ${mine ? 'bg-pine text-onpine rounded-br-md' : 'bg-surface rounded-bl-md'}`} style={{ boxShadow: 'var(--shadow)' }} aria-label={tr('Message from {0}. Open for reactions', { 0: name })}>
          {m.photo && (url ? <img src={url} alt={tr('Photo')} className="block max-h-[22rem] w-full object-cover" /> : <span className="block w-56 h-40 bg-surface2" aria-label={tr('Loading photo')} />)}
          {m.body && <span className="block px-3.5 py-2.5 text-[1.03rem] whitespace-pre-wrap break-words" style={{ userSelect: 'text' }}>{m.body}</span>}
        </button>
        <div className={`flex flex-wrap items-center gap-1.5 mt-1 px-1 ${mine ? 'justify-end' : ''}`}>
          {groups.map(([e, who]) => <button key={e} type="button" className="chip press !min-h-[2.2rem] !px-2.5" aria-pressed={!!meId && who.includes(meId)} onClick={() => onReact(e)} data-testid="reaction">{e}<span className="num">{who.length}</span></button>)}
          <span className="text-[0.84rem] text-ink2 num">{clock(m.at)}</span>
        </div>
      </div>
    </div>
  )
}
