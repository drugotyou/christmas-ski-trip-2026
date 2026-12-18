import { del as idbDel, get as idbGet, set as idbSet } from 'idb-keyval'
import { useMemo, useSyncExternalStore } from 'react'
import { api, ApiError, type RealtimeHandle } from './backend'
import type { Doc, Me, Session } from './types'
import { toast } from '../lib/bus'
import { tr } from '../i18n'

// Local first store: every change is applied on this phone at once, queued, and sent when there is signal.
// Other phones hear a short "changed" ping and pull what is new. With no signal the queue simply waits.

const params = new URLSearchParams(location.search)
const SLOT = params.get('slot') ?? sessionStorage.getItem('bozel-slot') ?? ''
if (SLOT) sessionStorage.setItem('bozel-slot', SLOT)
const KEY = 'bozel:v1:' + SLOT

export interface AppState {
  ready: boolean
  session: Session | null
  online: boolean
  live: boolean
  syncing: boolean
  pending: number
  lastSync: number
  presence: string[]
}

const docs = new Map<string, Doc>()
const kinds = new Map<string, Map<string, Doc>>()
const outbox = new Map<string, Doc>()
const kindVer = new Map<string, number>()
const subs = new Set<() => void>()
let cursor = 0
let state: AppState = { ready: false, session: null, online: navigator.onLine, live: false, syncing: false, pending: 0, lastSync: 0, presence: [] }
let rt: RealtimeHandle | null = null
let flushing: Promise<void> | null = null
let pulling: Promise<void> | null = null
let pullNext: Promise<void> | null = null
let pullNextFull = false
let lastPull = 0
let backoff = 0
let timer: ReturnType<typeof setInterval> | null = null
let persistT: ReturnType<typeof setTimeout> | null = null
let flushT: ReturnType<typeof setTimeout> | null = null
let emitQueued = false

const kindOf = (id: string) => id.split(':')[0]

function emit() {
  if (emitQueued) return
  emitQueued = true
  queueMicrotask(() => { emitQueued = false; for (const s of [...subs]) s() })
}
function subscribe(fn: () => void) { subs.add(fn); return () => { subs.delete(fn) } }
function setState(p: Partial<AppState>) {
  let changed = false
  for (const k in p) if ((state as any)[k] !== (p as any)[k]) changed = true
  if (!changed) return
  state = { ...state, ...p }
  emit()
}
function bump(kind: string) { kindVer.set(kind, (kindVer.get(kind) ?? 0) + 1); emit() }

function setLocal(d: Doc) {
  docs.set(d.id, d)
  let m = kinds.get(d.kind)
  if (!m) { m = new Map(); kinds.set(d.kind, m) }
  m.set(d.id, d)
  bump(d.kind)
}
function dropLocal(id: string) {
  const d = docs.get(id)
  if (!d) return
  docs.delete(id)
  kinds.get(d.kind)?.delete(id)
  bump(d.kind)
}

/** Write everything to the phone now. Used when a session starts and when the app is put away. */
function persistNow(): Promise<void> {
  if (persistT) { clearTimeout(persistT); persistT = null }
  if (!state.ready) return Promise.resolve()
  return idbSet(KEY, { docs: [...docs.values()], outbox: [...outbox.values()], cursor, session: state.session }).catch(() => {})
}
function persistSoon() {
  if (persistT) return
  persistT = setTimeout(() => { persistT = null; void persistNow() }, 80)
}
function flushSoon(ms = 120) {
  if (flushT) clearTimeout(flushT)
  flushT = setTimeout(() => { flushT = null; void flush() }, ms)
}

// ---------- reading ----------

export function getDoc<T = any>(id: string): Doc<T> | undefined { return docs.get(id) }
export function getData<T = any>(id: string): T | undefined { return docs.get(id)?.data }
export function listDocs<T = any>(kind: string): Doc<T>[] { return [...(kinds.get(kind)?.values() ?? [])] }
export function getState() { return state }
export const me = (): Me | null => state.session?.me ?? null

export function useApp(): AppState { return useSyncExternalStore(subscribe, () => state) }
export function useMe(): Me | null { return useApp().session?.me ?? null }
export function useDocs<T = any>(kind: string): Doc<T>[] {
  const v = useSyncExternalStore(subscribe, () => kindVer.get(kind) ?? 0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => listDocs<T>(kind), [kind, v])
}
export function useDoc<T = any>(id: string | undefined | null): Doc<T> | undefined {
  const kind = id ? kindOf(id) : ''
  useSyncExternalStore(subscribe, () => kindVer.get(kind) ?? 0)
  return id ? docs.get(id) : undefined
}
export function useData<T = any>(id: string | undefined | null): T | undefined { return useDoc<T>(id)?.data }

// ---------- writing ----------

export function put<T = any>(id: string, data: T) {
  const d: Doc<T> = { id, kind: kindOf(id), data, at: new Date().toISOString(), by: state.session?.me.id ?? null }
  setLocal(d)
  outbox.set(id, d)
  setState({ pending: outbox.size })
  persistSoon()
  flushSoon()
}
export function patch<T extends object>(id: string, part: Partial<T>) { put(id, { ...(docs.get(id)?.data ?? {}), ...part }) }
export function putMany(list: { id: string; data: any }[]) { for (const x of list) put(x.id, x.data) }
export function remove(id: string) {
  const cur = docs.get(id)
  const d: Doc = { id, kind: kindOf(id), data: cur?.data ?? {}, del: true, at: new Date().toISOString(), by: state.session?.me.id ?? null }
  dropLocal(id)
  outbox.set(id, d)
  setState({ pending: outbox.size })
  persistSoon()
  flushSoon()
}
export function uid(n = 16) { return crypto.randomUUID().replace(/-/g, '').slice(0, n) }

// ---------- sync ----------

function applyRemote(list: Doc[], full: boolean) {
  if (full) {
    const keep = new Set(list.filter((d) => !d.del).map((d) => d.id))
    for (const id of [...docs.keys()]) if (!keep.has(id) && !outbox.has(id)) dropLocal(id)
  }
  for (const d of list) {
    if (outbox.has(d.id)) continue
    if (d.del) dropLocal(d.id)
    else setLocal({ id: d.id, kind: d.kind, data: d.data, rev: d.rev, at: d.at, by: d.by })
  }
}

function handleErr(e: unknown) {
  const code = e instanceof ApiError ? e.code : 'SERVER'
  if (code === 'BOZEL_AUTH') { toast(tr('This phone was signed out of the trip. Join again with the family link.'), 'warn'); void signOut(); return }
  if (code === 'NETWORK') setState({ online: false })
  backoff = Math.min(backoff ? backoff * 2 : 4000, 60000)
  flushSoon(backoff)
}

/**
 * Fetch what changed. One pull runs at a time. A call made while one is running waits for a second
 * pull that starts when the first ends, so the caller always gets data at least as new as its call.
 */
export function pull(full = false): Promise<void> {
  if (!state.session) return Promise.resolve()
  if (!pulling) {
    pulling = doPull(full).finally(() => { pulling = null })
    return pulling
  }
  pullNextFull = pullNextFull || full
  if (!pullNext) {
    pullNext = pulling.then(() => {
      const f = pullNextFull
      pullNext = null
      pullNextFull = false
      return pull(f)
    })
  }
  return pullNext
}

async function doPull(full: boolean): Promise<void> {
  const s = state.session
  if (!s) return
  try {
    const res = await api.pull(s.token, full ? 0 : cursor)
    if (state.session?.token !== s.token) return
    applyRemote(res.docs, full || res.full)
    cursor = res.rev
    lastPull = Date.now()
    backoff = 0
    const same = JSON.stringify(res.me) === JSON.stringify(s.me) && res.topic === s.topic
    setState({ online: true, lastSync: lastPull, session: same ? state.session : { ...s, me: res.me, topic: res.topic, trip: res.trip } })
    if (res.topic !== s.topic) connectRealtime()
  } catch (e) {
    handleErr(e)
  } finally {
    persistSoon()
  }
}

/** Send queued changes. Safe to call at any time: calls made while one is running share its result. */
export function flush(): Promise<void> {
  if (flushing) return flushing.then(() => (outbox.size && navigator.onLine ? flush() : undefined))
  flushing = doFlush().finally(() => { flushing = null })
  return flushing
}

async function doFlush(): Promise<void> {
  const s = state.session
  if (!s || outbox.size === 0) return
  if (!navigator.onLine) { setState({ online: false }); return }
  setState({ syncing: true })
  let refetch = false
  try {
    while (outbox.size) {
      const batch = [...outbox.values()].slice(0, 150)
      const res = await api.push(s.token, batch)
      for (const d of batch) if (outbox.get(d.id) === d) outbox.delete(d.id)
      for (const o of res.ok) { const cur = docs.get(o.id); if (cur && !outbox.has(o.id)) cur.rev = o.rev }
      if (res.rejected.length) {
        refetch = true
        toast(res.rejected.some((r) => r.why === 'admin_only') ? tr('Only Dru can change that. Your edit was not saved.') : tr('One change was not allowed and was undone.'), 'warn')
      }
      rt?.send(res.rev)
    }
    backoff = 0
    setState({ online: true })
  } catch (e) {
    handleErr(e)
  } finally {
    setState({ syncing: false, pending: outbox.size })
    persistSoon()
  }
  if (refetch) await pull(true)
}

function connectRealtime() {
  rt?.close()
  rt = null
  const s = state.session
  if (!s) return
  rt = api.realtime(s.topic, s.me, {
    onPing: () => void pull(),
    onPresence: (ids) => setState({ presence: ids }),
    onStatus: (up) => setState({ live: up }),
  })
}

function startSync() {
  connectRealtime()
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    if (!state.session || document.visibilityState !== 'visible') return
    const age = Date.now() - lastPull
    if (age > (state.live ? 25000 : 6000)) void pull()
    if (outbox.size && !flushT && !flushing) void flush()
  }, 3000)
}

window.addEventListener('online', () => { setState({ online: true }); backoff = 0; void flush(); void pull() })
window.addEventListener('offline', () => setState({ online: false, live: false }))
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.session) { void pull(); void flush() }
  else if (state.session) void persistNow()
})
window.addEventListener('pagehide', () => { if (state.session) void persistNow() })

export async function boot(): Promise<void> {
  const saved = (await idbGet(KEY).catch(() => null)) as { docs: Doc[]; outbox: Doc[]; cursor: number; session: Session | null } | null
  if (saved?.session) {
    for (const d of saved.docs ?? []) setLocal(d)
    for (const d of saved.outbox ?? []) outbox.set(d.id, d)
    cursor = saved.cursor ?? 0
    state = { ...state, session: saved.session, pending: outbox.size }
  }
  setState({ ready: true })
  if (state.session) { startSync(); void pull(); void flush() }
}

export async function join(code: string, name: string, color: string, person: string | null): Promise<Session> {
  const s = await api.join(code, name, color, person)
  for (const id of [...docs.keys()]) dropLocal(id)
  outbox.clear()
  cursor = 0
  setState({ session: s, pending: 0 })
  await pull(true)
  startSync()
  await persistNow()
  return s
}

/**
 * Open the trip as a member who has already joined, using their key (the session token copied from
 * another browser). The Home Screen app on iPhone keeps its own storage, apart from Safari, so this is
 * how the same person carries on there without joining a second time.
 */
export async function joinWithKey(key: string): Promise<Session> {
  const tok = key.trim()
  const res = await api.pull(tok, 0)
  for (const id of [...docs.keys()]) dropLocal(id)
  outbox.clear()
  const s: Session = { token: tok, me: res.me, trip: res.trip, topic: res.topic }
  setState({ session: s, pending: 0 })
  applyRemote(res.docs, true)
  cursor = res.rev
  lastPull = Date.now()
  startSync()
  await persistNow()
  return s
}

export async function saveProfile(name: string, color: string, person: string | null) {
  const s = state.session
  if (!s) return
  const m = await api.profile(s.token, name, color, person)
  setState({ session: { ...s, me: m } })
  await persistNow()
  void pull()
}

export async function signOut() {
  rt?.close()
  rt = null
  if (timer) clearInterval(timer)
  for (const id of [...docs.keys()]) dropLocal(id)
  outbox.clear()
  cursor = 0
  setState({ session: null, pending: 0, presence: [], live: false })
  await idbDel(KEY).catch(() => {})
}

export const token = () => state.session?.token ?? ''
export const slotSuffix = () => (SLOT ? `?slot=${encodeURIComponent(SLOT)}` : '')
