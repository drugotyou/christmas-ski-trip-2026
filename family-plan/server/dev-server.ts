// Local stand-in for the Supabase backend, used for development and automated tests.
// Same function names, arguments and permission rules as supabase/migrations/001_bozel_family_plan.sql.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { canWrite } from '../src/sync/permissions'
import type { Doc, Role } from '../src/sync/types'
import { demoSeed } from '../tests/fixtures/demo-seed'

interface Member { id: string; name: string; color: string; role: Role; person: string | null; token: string; revoked: boolean; joined: string }
interface Invite { code: string; role: Role; label: string; max: number | null; uses: number; revoked: boolean; at: string }
interface Row extends Doc { rev: number; del: boolean }

export class DevBackend {
  docs = new Map<string, Row>()
  seed = new Map<string, Doc>()
  members = new Map<string, Member>()
  invites = new Map<string, Invite>()
  photos = new Map<string, { mime: string; b64: string }>()
  rev = 0
  topic = 'dev-topic'
  friendTopic = 'dev-friend-topic'
  listeners = new Set<{ topic: string; id: string; res: ServerResponse }>()

  constructor(seed: Doc[] = demoSeed()) { this.reset(seed) }

  reset(seed: Doc[]) {
    this.docs.clear(); this.seed.clear(); this.members.clear(); this.invites.clear(); this.photos.clear(); this.rev = 0
    const at = new Date().toISOString()
    for (const [code, role, max] of [['FAMILY1', 'family', null], ['ADMIN1', 'admin', 5], ['FRIEND1', 'friend', 5]] as const) {
      this.invites.set(code, { code, role, label: role, max, uses: 0, revoked: false, at })
    }
    for (const d of seed) { this.seed.set(d.id, d); this.putDoc(d.id, d.kind, d.data, null, false) }
  }

  private putDoc(id: string, kind: string, data: unknown, by: string | null, del: boolean): number {
    const rev = ++this.rev
    this.docs.set(id, { id, kind, data: del ? {} : data, rev, at: new Date().toISOString(), by, del })
    return rev
  }
  private auth(token: string): Member {
    for (const m of this.members.values()) if (m.token === token && !m.revoked) return m
    throw new Error('BOZEL_AUTH')
  }
  private memberDoc(m: Member) { return { name: m.name, color: m.color, role: m.role, person: m.person, joined: m.joined } }
  private friendVisible = (bookId: string) => { const b = this.docs.get(bookId); return !!b && !b.del && b.data?.friend === true }
  private out(r: Row) { return { id: r.id, kind: r.kind, data: r.del ? {} : r.data, rev: r.rev, at: r.at, by: r.by, del: r.del } }
  private notify(friend = false) { this.emit(this.topic, 'changed', { rev: this.rev }); if (friend) this.emit(this.friendTopic, 'changed', { rev: this.rev }) }

  emit(topic: string, event: string, data: unknown, except?: string) {
    for (const l of this.listeners) if (l.topic === topic && l.id !== except) l.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }
  presence(topic: string) {
    const ids = [...new Set([...this.listeners].filter((l) => l.topic === topic).map((l) => l.id))]
    this.emit(topic, 'presence', ids)
  }

  call(name: string, a: any): unknown {
    switch (name) {
      case 'join': {
        const nm = String(a.p_name ?? '').trim()
        if (nm.length < 1 || nm.length > 40) throw new Error('BOZEL_NAME')
        const code = String(a.p_code ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
        const inv = this.invites.get(code)
        if (!inv || inv.revoked || (inv.max != null && inv.uses >= inv.max)) throw new Error('BOZEL_CODE')
        const color = /^#[0-9a-fA-F]{6}$/.test(a.p_color ?? '') ? String(a.p_color).toLowerCase() : '#2f6b4f'
        const person = inv.role === 'friend' ? null : (/^[a-z0-9_-]{1,20}$/.test(a.p_person ?? '') ? a.p_person : null)
        const m: Member = { id: randomUUID(), name: nm, color, role: inv.role, person, token: randomUUID() + randomUUID(), revoked: false, joined: new Date().toISOString() }
        this.members.set(m.id, m)
        inv.uses++
        this.putDoc('member:' + m.id, 'member', this.memberDoc(m), m.id, false)
        this.notify()
        return { token: m.token, member: { id: m.id, name: m.name, color: m.color, role: m.role, person: m.person }, trip: { id: 'dev', name: 'Demo Alpine Week' }, topic: m.role === 'friend' ? this.friendTopic : this.topic }
      }
      case 'pull': {
        const m = this.auth(a.p_token)
        const since = Number(a.p_since ?? 0)
        let rows = [...this.docs.values()].sort((x, y) => x.rev - y.rev)
        if (m.role === 'friend') {
          rows = rows.filter((d) => !d.del && (d.kind === 'rest' || ((d.kind === 'book' || d.kind === 'guide') && d.data?.friend === true) ||
            (d.kind === 'bstate' && this.friendVisible('book:' + d.id.slice(7))) || d.id === 'member:' + m.id))
        } else rows = rows.filter((d) => d.rev > since)
        return { rev: this.rev, docs: rows.map((r) => this.out(r)), full: m.role === 'friend', me: { id: m.id, name: m.name, color: m.color, role: m.role, person: m.person }, trip: { id: 'dev', name: 'Demo Alpine Week' }, topic: m.role === 'friend' ? this.friendTopic : this.topic }
      }
      case 'push': {
        const m = this.auth(a.p_token)
        if (!Array.isArray(a.p_docs)) throw new Error('BOZEL_BAD')
        const ok: unknown[] = [], rejected: unknown[] = []
        let friendish = false
        for (const d of a.p_docs) {
          const why = canWrite(m, d.id, d.kind, d.data ?? {}, this.docs.get(d.id) ?? null, this.friendVisible)
          if (why) { rejected.push({ id: d.id, why }); continue }
          ok.push({ id: d.id, rev: this.putDoc(d.id, d.kind, d.data ?? {}, m.id, !!d.del) })
          if (['bstate', 'book', 'rest', 'guide'].includes(d.kind)) friendish = true
        }
        if (ok.length) this.notify(friendish)
        return { ok, rejected, rev: this.rev }
      }
      case 'profile': {
        const m = this.auth(a.p_token)
        m.name = String(a.p_name ?? m.name).trim() || m.name
        if (/^#[0-9a-fA-F]{6}$/.test(a.p_color ?? '')) m.color = String(a.p_color).toLowerCase()
        m.person = m.role === 'friend' ? null : (/^[a-z0-9_-]{1,20}$/.test(a.p_person ?? '') ? a.p_person : null)
        this.putDoc('member:' + m.id, 'member', this.memberDoc(m), m.id, false)
        this.notify()
        return { id: m.id, name: m.name, color: m.color, role: m.role, person: m.person }
      }
      case 'member_admin': {
        const m = this.auth(a.p_token)
        if (m.role !== 'admin') throw new Error('BOZEL_DENIED')
        const t = this.members.get(a.p_member)
        if (!t) throw new Error('BOZEL_BAD')
        if (a.p_action === 'remove') { if (t.id === m.id) throw new Error('BOZEL_BAD'); t.revoked = true; this.putDoc('member:' + t.id, 'member', {}, m.id, true) }
        else if (a.p_action === 'role' && ['admin', 'family'].includes(a.p_role) && t.role !== 'friend') { t.role = a.p_role; this.putDoc('member:' + t.id, 'member', this.memberDoc(t), m.id, false) }
        else throw new Error('BOZEL_BAD')
        this.notify()
        return { ok: true }
      }
      case 'invites': {
        const m = this.auth(a.p_token)
        if (m.role !== 'admin') throw new Error('BOZEL_DENIED')
        return [...this.invites.values()]
      }
      case 'invite_create': {
        const m = this.auth(a.p_token)
        if (m.role !== 'admin') throw new Error('BOZEL_DENIED')
        const code = randomUUID().replace(/-/g, '').slice(0, 10).toUpperCase()
        this.invites.set(code, { code, role: a.p_role, label: a.p_label ?? '', max: a.p_max_uses ?? null, uses: 0, revoked: false, at: new Date().toISOString() })
        return { code, role: a.p_role }
      }
      case 'invite_revoke': {
        const m = this.auth(a.p_token)
        if (m.role !== 'admin') throw new Error('BOZEL_DENIED')
        const inv = this.invites.get(a.p_code)
        if (inv) inv.revoked = true
        return { ok: true }
      }
      case 'photo_put': {
        const m = this.auth(a.p_token)
        if (m.role === 'friend') throw new Error('BOZEL_DENIED')
        if (!this.photos.has(a.p_id)) this.photos.set(a.p_id, { mime: a.p_mime, b64: a.p_b64 })
        return { id: a.p_id }
      }
      case 'photo_get': {
        const m = this.auth(a.p_token)
        if (m.role === 'friend') throw new Error('BOZEL_DENIED')
        return this.photos.get(a.p_id) ?? null
      }
      case 'seed_load': {
        const m = this.auth(a.p_token)
        if (m.role !== 'admin') throw new Error('BOZEL_DENIED')
        if (a.p_replace) this.seed.clear()
        let n = 0
        for (const d of a.p_docs as Doc[]) { if (!d.id || !d.kind || d.kind === 'member') continue; this.seed.set(d.id, d); this.putDoc(d.id, d.kind, d.data, m.id, false); n++ }
        this.notify(true)
        return { loaded: n }
      }
      case 'seed_reset': {
        const m = this.auth(a.p_token)
        if (m.role !== 'admin') throw new Error('BOZEL_DENIED')
        if (!this.seed.size) throw new Error('BOZEL_NO_SEED')
        const keep = ['msg', 'react', 'pin', 'exp', 'status']
        let removed = 0
        for (const d of [...this.docs.values()]) {
          if (d.del || d.kind === 'member' || this.seed.has(d.id)) continue
          if (a.p_scope !== 'all' && keep.includes(d.kind)) continue
          this.putDoc(d.id, d.kind, {}, m.id, true); removed++
        }
        for (const d of this.seed.values()) this.putDoc(d.id, d.kind, d.data, m.id, false)
        this.notify(true)
        return { restored: this.seed.size, removed }
      }
      case 'push_sub': case 'push_unsub': this.auth(a.p_token); return { ok: true }
      default: throw new Error('BOZEL_BAD')
    }
  }
}

function body(req: IncomingMessage): Promise<any> {
  return new Promise((resolve) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}) } catch { resolve({}) } }) })
}

export function startDevServer(port = 8787, seed?: Doc[]) {
  const be = new DevBackend(seed)
  const server = createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*')
    res.setHeader('access-control-allow-headers', 'content-type')
    res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS')
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return }
    const url = new URL(req.url ?? '/', 'http://x')
    if (url.pathname === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
      res.write('retry: 1500\n\n')
      const l = { topic: url.searchParams.get('topic') ?? '', id: url.searchParams.get('id') ?? '', res }
      be.listeners.add(l)
      be.presence(l.topic)
      req.on('close', () => { be.listeners.delete(l); be.presence(l.topic) })
      return
    }
    const send = (code: number, data: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(data)) }
    if (req.method === 'POST' && url.pathname === '/broadcast') { const b = await body(req); be.emit(b.topic, 'changed', { rev: b.rev }, b.from); send(200, { ok: true }); return }
    if (req.method === 'POST' && url.pathname === '/__reset') { be.reset(seed ?? demoSeed()); send(200, { ok: true }); return }
    if (req.method === 'POST' && url.pathname.startsWith('/rpc/bozel_')) {
      try { send(200, be.call(url.pathname.slice('/rpc/bozel_'.length), await body(req)) ?? null) }
      catch (e) { send(400, { message: (e as Error).message }) }
      return
    }
    send(404, { message: 'not found' })
  })
  server.listen(port, '127.0.0.1')
  return { server, be }
}

if (process.argv[1]?.endsWith('dev-server.ts')) {
  const real = process.env.SEED === 'real' && existsSync('seed-private/seed.json')
  const seed = real ? (JSON.parse(readFileSync('seed-private/seed.json', 'utf8')) as Doc[]) : undefined
  const port = Number(process.env.PORT ?? 8787)
  startDevServer(port, seed)
  console.log(`dev backend on http://127.0.0.1:${port} (${real ? 'real private seed' : 'demo seed'}). Codes: FAMILY1, ADMIN1, FRIEND1`)
}
