import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js'
import type { Doc, Me, Session } from './types'

// One contract, two transports:
//  - Supabase: public "bozel_*" database functions plus a Realtime broadcast channel.
//  - Local test server (server/dev-server.ts): the same functions over HTTP with server sent events.

const SUPA_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPA_KEY = import.meta.env.VITE_SUPABASE_KEY as string | undefined
const DEV_URL = import.meta.env.VITE_DEV_SERVER as string | undefined

export class ApiError extends Error {
  code: string
  constructor(code: string) { super(code); this.code = code }
}

export interface PullResult { rev: number; docs: Doc[]; full: boolean; me: Me; trip: { id: string; name: string }; topic: string }
export interface PushResult { ok: { id: string; rev: number }[]; rejected: { id: string; why: string }[]; rev: number }
export interface Invite { code: string; role: string; label: string; max: number | null; uses: number; revoked: boolean; at: string }
export interface RealtimeHandle { send(rev: number): void; close(): void }
export interface RealtimeHandlers { onPing(): void; onPresence(ids: string[]): void; onStatus(up: boolean): void }

let supa: SupabaseClient | null = null
function client(): SupabaseClient {
  if (!supa) {
    if (!SUPA_URL || !SUPA_KEY) throw new ApiError('NO_BACKEND')
    supa = createClient(SUPA_URL, SUPA_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { params: { eventsPerSecond: 5 } },
    })
  }
  return supa
}

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  if (DEV_URL) {
    let res: Response
    try {
      res = await fetch(`${DEV_URL}/rpc/bozel_${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args) })
    } catch { throw new ApiError('NETWORK') }
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new ApiError(body?.message || 'SERVER')
    return body as T
  }
  let out: { data: unknown; error: { message?: string } | null }
  try {
    out = await client().rpc(`bozel_${name}`, args)
  } catch { throw new ApiError('NETWORK') }
  if (out.error) {
    const msg = out.error.message || ''
    if (/^BOZEL_[A-Z_]+$/.test(msg)) throw new ApiError(msg)
    if (/fetch|network|load failed|timeout/i.test(msg)) throw new ApiError('NETWORK')
    throw new ApiError(msg || 'SERVER')
  }
  return out.data as T
}

/** Ask Claude about the plan. The key stays on the server: the phone only sends the question and its session token. */
export async function askAi(token: string, question: string, history: { role: 'user' | 'assistant'; content: string }[] = []): Promise<string> {
  if (DEV_URL || !SUPA_URL || !SUPA_KEY) throw new ApiError('NOT_CONFIGURED')
  let res: Response
  try {
    res = await fetch(`${SUPA_URL}/functions/v1/bozel-ask`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: SUPA_KEY, authorization: `Bearer ${SUPA_KEY}` }, body: JSON.stringify({ token, question, history }) })
  } catch { throw new ApiError('NETWORK') }
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.answer) throw new ApiError(body?.error || 'AI_ERROR')
  return body.answer as string
}

export const api = {
  configured: () => Boolean(DEV_URL || (SUPA_URL && SUPA_KEY)),
  join: (code: string, name: string, color: string, person: string | null) =>
    rpc<Session & { member: Me }>('join', { p_code: code, p_name: name, p_color: color, p_person: person }).then((r) => ({ token: r.token, me: r.member, trip: r.trip, topic: r.topic }) as Session),
  pull: (token: string, since: number) => rpc<PullResult>('pull', { p_token: token, p_since: since }),
  push: (token: string, docs: Doc[]) =>
    rpc<PushResult>('push', { p_token: token, p_docs: docs.map((d) => ({ id: d.id, kind: d.kind, data: d.data, del: !!d.del })) }),
  profile: (token: string, name: string, color: string, person: string | null) =>
    rpc<Me>('profile', { p_token: token, p_name: name, p_color: color, p_person: person }),
  memberAdmin: (token: string, member: string, action: 'remove' | 'role', role?: string) =>
    rpc<{ ok: boolean }>('member_admin', { p_token: token, p_member: member, p_action: action, p_role: role ?? null }),
  invites: (token: string) => rpc<Invite[]>('invites', { p_token: token }),
  inviteCreate: (token: string, role: string, label: string, max: number | null) =>
    rpc<{ code: string; role: string }>('invite_create', { p_token: token, p_role: role, p_label: label, p_max_uses: max }),
  inviteRevoke: (token: string, code: string) => rpc<{ ok: boolean }>('invite_revoke', { p_token: token, p_code: code }),
  photoPut: (token: string, id: string, mime: string, b64: string) =>
    rpc<{ id: string }>('photo_put', { p_token: token, p_id: id, p_mime: mime, p_b64: b64 }),
  photoGet: (token: string, id: string) => rpc<{ mime: string; b64: string } | null>('photo_get', { p_token: token, p_id: id }),
  seedLoad: (token: string, docs: Doc[], replace: boolean) =>
    rpc<{ loaded: number }>('seed_load', { p_token: token, p_docs: docs.map((d) => ({ id: d.id, kind: d.kind, data: d.data })), p_replace: replace }),
  seedReset: (token: string, scope: 'plan' | 'all') => rpc<{ restored: number; removed: number }>('seed_reset', { p_token: token, p_scope: scope }),
  pushSub: (token: string, endpoint: string, p256dh: string, auth: string) =>
    rpc<{ ok: boolean }>('push_sub', { p_token: token, p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth }),

  realtime(topic: string, me: Me, h: RealtimeHandlers): RealtimeHandle {
    if (DEV_URL) {
      const es = new EventSource(`${DEV_URL}/events?topic=${encodeURIComponent(topic)}&id=${encodeURIComponent(me.id)}`)
      es.addEventListener('changed', () => h.onPing())
      es.addEventListener('presence', (e) => { try { h.onPresence(JSON.parse((e as MessageEvent).data)) } catch { /* ignore */ } })
      es.onopen = () => h.onStatus(true)
      es.onerror = () => h.onStatus(false)
      return {
        send: (rev) => { void fetch(`${DEV_URL}/broadcast`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ topic, rev, from: me.id }) }).catch(() => {}) },
        close: () => es.close(),
      }
    }
    let ch: RealtimeChannel | null = null
    try {
      ch = client().channel(topic, { config: { broadcast: { self: false }, presence: { key: me.id } } })
      ch.on('broadcast', { event: 'changed' }, () => h.onPing())
        .on('presence', { event: 'sync' }, () => h.onPresence(Object.keys(ch!.presenceState())))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') { h.onStatus(true); void ch!.track({ at: Date.now() }) }
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') h.onStatus(false)
        })
    } catch { h.onStatus(false) }
    return {
      send: (rev) => { void ch?.send({ type: 'broadcast', event: 'changed', payload: { rev } }).catch(() => {}) },
      close: () => { if (ch) void client().removeChannel(ch) },
    }
  },
}
