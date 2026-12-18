import { describe, expect, it } from 'vitest'
import { DevBackend } from '../../server/dev-server'
import { DEMO_DAY_1 } from '../fixtures/demo-seed'

// The local backend follows the same contract as the database functions in supabase/migrations.
const join = (be: DevBackend, code: string, name: string) => be.call('join', { p_code: code, p_name: name, p_color: '#1f5a41', p_person: null }) as any
const pull = (be: DevBackend, token: string, since = 0) => be.call('pull', { p_token: token, p_since: since }) as any
const push = (be: DevBackend, token: string, docs: any[]) => be.call('push', { p_token: token, p_docs: docs }) as any

describe('invite and join', () => {
  it('joins by code in any spelling and hands out a session', () => {
    const be = new DevBackend()
    const s = join(be, ' family-1 ', 'Mum')
    expect(s.member).toMatchObject({ name: 'Mum', role: 'family' })
    expect(s.token.length).toBeGreaterThan(30)
    expect(pull(be, s.token).docs.some((d: any) => d.id === 'trip')).toBe(true)
  })
  it('refuses wrong, revoked and used up codes, and empty names', () => {
    const be = new DevBackend()
    expect(() => join(be, 'NOPE', 'x')).toThrow('BOZEL_CODE')
    expect(() => join(be, 'FAMILY1', '   ')).toThrow('BOZEL_NAME')
    const admin = join(be, 'ADMIN1', 'Dru')
    const made = be.call('invite_create', { p_token: admin.token, p_role: 'family', p_label: 'one', p_max_uses: 1 }) as any
    join(be, made.code, 'First')
    expect(() => join(be, made.code, 'Second')).toThrow('BOZEL_CODE')
    be.call('invite_revoke', { p_token: admin.token, p_code: 'FAMILY1' })
    expect(() => join(be, 'FAMILY1', 'Late')).toThrow('BOZEL_CODE')
    expect(() => pull(be, 'not-a-token')).toThrow('BOZEL_AUTH')
  })
  it('only the admin sees and creates invite codes', () => {
    const be = new DevBackend()
    const fam = join(be, 'FAMILY1', 'Sister')
    expect(() => be.call('invites', { p_token: fam.token })).toThrow('BOZEL_DENIED')
    expect(() => be.call('invite_create', { p_token: fam.token, p_role: 'admin' })).toThrow('BOZEL_DENIED')
  })
})

describe('sync', () => {
  it('sends only what changed since the last pull, including deletions', () => {
    const be = new DevBackend()
    const a = join(be, 'ADMIN1', 'Dru')
    const first = pull(be, a.token)
    expect(pull(be, a.token, first.rev).docs).toEqual([])
    push(be, a.token, [{ id: 'tick:a-wake', kind: 'tick', data: { done: true, by: a.member.id, at: 'now' } }])
    const next = pull(be, a.token, first.rev)
    expect(next.docs.map((d: any) => d.id)).toEqual(['tick:a-wake'])
    push(be, a.token, [{ id: 'tick:a-wake', kind: 'tick', data: {}, del: true }])
    expect(pull(be, a.token, next.rev).docs[0]).toMatchObject({ id: 'tick:a-wake', del: true })
  })
  it('lets family tick, vote, chat and suggest, and rejects edits to the plan', () => {
    const be = new DevBackend()
    const a = join(be, 'ADMIN1', 'Dru')
    const f = join(be, 'FAMILY1', 'Brother')
    const day = pull(be, f.token).docs.find((d: any) => d.id === `day:${DEMO_DAY_1}`)
    const res = push(be, f.token, [
      { id: 'tick:a-wake', kind: 'tick', data: { done: true, by: f.member.id } },
      { id: `vote:rest:lac:${f.member.id}`, kind: 'vote', data: { v: 1 } },
      { id: 'msg:m1', kind: 'msg', data: { ch: 'general', body: 'hi', by: f.member.id } },
      { id: 'sugg:s1', kind: 'sugg', data: { by: f.member.id, type: 'note', title: 'Hot chocolate' } },
      { id: day.id, kind: 'day', data: { ...day.data, locked: true } },
      { id: 'trip', kind: 'trip', data: { moneyLanded: true } },
      { id: `vote:rest:lac:${a.member.id}`, kind: 'vote', data: { v: 1 } },
      { id: 'msg:m2', kind: 'msg', data: { ch: 'general', body: 'forged', by: a.member.id } },
      { id: 'pin:m1', kind: 'pin', data: {} },
    ])
    expect(res.ok.map((o: any) => o.id)).toEqual(['tick:a-wake', `vote:rest:lac:${f.member.id}`, 'msg:m1', 'sugg:s1'])
    expect(Object.fromEntries(res.rejected.map((r: any) => [r.id.split(':')[0], r.why]))).toEqual({ day: 'admin_only', trip: 'admin_only', vote: 'not_yours', msg: 'not_yours', pin: 'admin_only' })
    expect(pull(be, a.token).docs.find((d: any) => d.id === day.id).data.locked).toBe(false)
    expect(push(be, f.token, [{ id: 'msg:m1', kind: 'msg', data: { by: f.member.id }, del: true }]).ok).toHaveLength(1)
  })
  it('the admin edits times, locks days and removes members', () => {
    const be = new DevBackend()
    const a = join(be, 'ADMIN1', 'Dru')
    const f = join(be, 'FAMILY1', 'Brother')
    const day = pull(be, a.token).docs.find((d: any) => d.id === `day:${DEMO_DAY_1}`)
    expect(push(be, a.token, [{ id: day.id, kind: 'day', data: { ...day.data, locked: true } }]).rejected).toEqual([])
    expect(pull(be, f.token).docs.find((d: any) => d.id === day.id).data.locked).toBe(true)
    be.call('member_admin', { p_token: a.token, p_member: f.member.id, p_action: 'remove' })
    expect(() => pull(be, f.token)).toThrow('BOZEL_AUTH')
  })
})

describe('the booking friend', () => {
  it('sees restaurants and shared booking tasks only: no chat, no money, no schedule', () => {
    const be = new DevBackend()
    const a = join(be, 'ADMIN1', 'Dru')
    push(be, a.token, [{ id: 'msg:m1', kind: 'msg', data: { ch: 'general', body: 'secret', by: a.member.id } }, { id: 'exp:e1', kind: 'exp', data: { by: a.member.id, amount: 10 } }])
    const fr = join(be, 'FRIEND1', 'Friend')
    const got = pull(be, fr.token)
    const kinds = new Set(got.docs.map((d: any) => d.kind))
    expect([...kinds].sort()).toEqual(['book', 'guide', 'member', 'rest'])
    expect(got.docs.filter((d: any) => d.kind === 'book').map((d: any) => d.id)).toEqual(['book:dinner-1'])
    expect(got.docs.filter((d: any) => d.kind === 'member')).toHaveLength(1)
    expect(got.full).toBe(true)
    expect(got.topic).not.toBe(pull(be, a.token).topic)
  })
  it('may update a shared task and nothing else', () => {
    const be = new DevBackend()
    const a = join(be, 'ADMIN1', 'Dru')
    const fr = join(be, 'FRIEND1', 'Friend')
    const res = push(be, fr.token, [
      { id: 'bstate:dinner-1', kind: 'bstate', data: { status: 'confirmed', by: fr.member.id } },
      { id: 'bstate:passes', kind: 'bstate', data: { status: 'paid' } },
      { id: 'msg:m9', kind: 'msg', data: { by: fr.member.id, body: 'hello' } },
      { id: 'tick:a-wake', kind: 'tick', data: { done: true } },
    ])
    expect(res.ok.map((o: any) => o.id)).toEqual(['bstate:dinner-1'])
    expect(res.rejected.map((r: any) => r.why)).toEqual(['not_visible', 'read_only', 'read_only'])
    expect(pull(be, a.token).docs.find((d: any) => d.id === 'bstate:dinner-1').data.status).toBe('confirmed')
    expect(pull(be, fr.token).docs.some((d: any) => d.id === 'bstate:dinner-1')).toBe(true)
    expect(() => be.call('photo_get', { p_token: fr.token, p_id: 'x' })).toThrow('BOZEL_DENIED')
  })
})

describe('seed', () => {
  it('reset puts the plan back and keeps chat and expenses unless asked for everything', () => {
    const be = new DevBackend()
    const a = join(be, 'ADMIN1', 'Dru')
    const day = pull(be, a.token).docs.find((d: any) => d.id === `day:${DEMO_DAY_1}`)
    push(be, a.token, [
      { id: day.id, kind: 'day', data: { ...day.data, title: 'Changed' } },
      { id: 'tick:a-wake', kind: 'tick', data: { done: true } },
      { id: 'msg:m1', kind: 'msg', data: { by: a.member.id, body: 'keep me' } },
    ])
    const r = be.call('seed_reset', { p_token: a.token, p_scope: 'plan' }) as any
    expect(r.removed).toBe(1)
    const after = pull(be, a.token).docs
    expect(after.find((d: any) => d.id === day.id).data.title).toBe(day.data.title)
    expect(after.find((d: any) => d.id === 'tick:a-wake').del).toBe(true)
    expect(after.find((d: any) => d.id === 'msg:m1').del).toBe(false)
    be.call('seed_reset', { p_token: a.token, p_scope: 'all' })
    expect(pull(be, a.token).docs.find((d: any) => d.id === 'msg:m1').del).toBe(true)
    const fam = join(be, 'FAMILY1', 'Mum')
    expect(() => be.call('seed_reset', { p_token: fam.token, p_scope: 'all' })).toThrow('BOZEL_DENIED')
  })
})
