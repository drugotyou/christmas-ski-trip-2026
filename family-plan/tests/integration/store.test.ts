import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { startDevServer } from '../../server/dev-server'
import type { Day } from '../../src/sync/types'
import { DEMO_DAY_1 } from '../fixtures/demo-seed'

// The real phone store, talking to the local backend over HTTP. Each "phone" is a fresh copy of the store.
type Store = typeof import('../../src/sync/store')
let srv: ReturnType<typeof startDevServer>

async function phone(slot: string): Promise<Store> {
  vi.resetModules()
  window.history.replaceState(null, '', `/?slot=${slot}`)
  const store = await import('../../src/sync/store')
  await store.boot()
  return store
}
const online = (v: boolean) => Object.defineProperty(navigator, 'onLine', { value: v, configurable: true })

beforeAll(async () => { srv = startDevServer(8799); await new Promise((r) => setTimeout(r, 150)) })
afterAll(() => { srv.server.close() })

describe('two phones, one plan', () => {
  let dru: Store, mum: Store
  it('both get the seeded plan after joining', async () => {
    dru = await phone('dru')
    await dru.join('ADMIN1', 'Dru', '#1f5a41', null)
    mum = await phone('mum')
    await mum.join('FAMILY1', 'Mum', '#b4763a', 'mum')
    expect(dru.getData('trip').name).toBe('Demo Alpine Week')
    expect(mum.listDocs('day')).toHaveLength(2)
    expect(mum.me()).toMatchObject({ role: 'family', person: 'mum' })
  })
  it('a tick on one phone reaches the other, with who ticked it', async () => {
    mum.put('tick:a-bfast', { done: true, by: mum.me()!.id, at: new Date().toISOString() })
    expect(mum.getData('tick:a-bfast').done).toBe(true)
    await mum.flush()
    await dru.pull()
    expect(dru.getData('tick:a-bfast')).toMatchObject({ done: true, by: mum.me()!.id })
    expect(dru.getDoc(`member:${mum.me()!.id}`)!.data.name).toBe('Mum')
  })
  it('an admin edit reaches the family, and a family edit to the plan is undone', async () => {
    const day = dru.getData<Day>(`day:${DEMO_DAY_1}`)!
    dru.put(`day:${DEMO_DAY_1}`, { ...day, lastLift: 990 })
    await dru.flush()
    await mum.pull()
    expect(mum.getData<Day>(`day:${DEMO_DAY_1}`)!.lastLift).toBe(990)
    mum.put(`day:${DEMO_DAY_1}`, { ...day, title: 'Mum changed this' })
    expect(mum.getData<Day>(`day:${DEMO_DAY_1}`)!.title).toBe('Mum changed this')
    await mum.flush()
    await vi.waitFor(() => expect(mum.getData<Day>(`day:${DEMO_DAY_1}`)!.title).toBe(day.title), { timeout: 3000 })
    await dru.pull()
    expect(dru.getData<Day>(`day:${DEMO_DAY_1}`)!.title).toBe(day.title)
  })
  it('keeps changes made with no signal and sends them when it comes back', async () => {
    online(false)
    mum.put('tick:a-dog', { done: true, by: mum.me()!.id, at: new Date().toISOString() })
    await mum.flush()
    expect(mum.getState().pending).toBe(1)
    await dru.pull()
    expect(dru.getData('tick:a-dog')).toBeUndefined()
    await new Promise((r) => setTimeout(r, 450))

    // The app is closed and opened again while still offline: the tick and the queue are still there.
    mum = await phone('mum')
    expect(mum.getData('tick:a-dog').done).toBe(true)
    expect(mum.getState().pending).toBe(1)
    expect(mum.getData('trip').name).toBe('Demo Alpine Week')

    online(true)
    await mum.flush()
    expect(mum.getState().pending).toBe(0)
    dru = await phone('dru')
    await dru.pull()
    expect(dru.getData('tick:a-dog').done).toBe(true)
  })
  it('deleting travels too', async () => {
    mum.put('msg:hello', { ch: 'general', body: 'hello', by: mum.me()!.id, at: new Date().toISOString() })
    await mum.flush()
    await dru.pull()
    expect(dru.getData('msg:hello').body).toBe('hello')
    mum.remove('msg:hello')
    await mum.flush()
    await dru.pull()
    expect(dru.getData('msg:hello')).toBeUndefined()
  })
  it('a key opens the plan as the same person on a second screen, with no second member', async () => {
    const key = mum.token()
    const home = await phone('mum-home')
    expect(home.me()).toBeNull()
    await expect(home.joinWithKey('0'.repeat(64))).rejects.toMatchObject({ code: 'BOZEL_AUTH' })
    expect(home.me()).toBeNull()
    const s = await home.joinWithKey(`  ${key}\n`)
    expect(s.me).toMatchObject({ id: mum.me()!.id, name: 'Mum', role: 'family' })
    expect(home.listDocs('day')).toHaveLength(2)
    expect(home.listDocs('member').filter((d) => d.data.name === 'Mum')).toHaveLength(1)
    home.put('ctick:2026-12-20:gloves', { done: true, by: home.me()!.id, at: new Date().toISOString() })
    await home.flush()
    await mum.pull()
    expect(mum.getData('ctick:2026-12-20:gloves')).toMatchObject({ done: true, by: mum.me()!.id })
  })
  it('a removed member is signed out on the next sync', async () => {
    const { api } = await import('../../src/sync/backend')
    dru = await phone('dru')
    await api.memberAdmin(dru.token(), mum.me()!.id, 'remove')
    mum = await phone('mum')
    await mum.pull()
    await vi.waitFor(() => expect(mum.me()).toBeNull(), { timeout: 3000 })
  })
})
