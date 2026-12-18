import type { Doc } from '../sync/types'

const b64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

/** Fetches the encrypted trip seed shipped with the app and decrypts it with the key from the setup link. */
export async function loadEncryptedSeed(keyB64: string): Promise<Doc[]> {
  const res = await fetch('/seed.enc', { cache: 'no-store' })
  if (!res.ok) throw new Error('Seed file not found')
  const buf = new Uint8Array(await res.arrayBuffer())
  const key = await crypto.subtle.importKey('raw', b64url(keyB64), 'AES-GCM', false, ['decrypt'])
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, key, buf.slice(12))
  const stream = new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))
  return JSON.parse(await new Response(stream).text()) as Doc[]
}
