import { get as idbGet, set as idbSet } from 'idb-keyval'
import { useEffect, useState } from 'react'
import { api } from '../sync/backend'
import { token, uid } from '../sync/store'

// Chat photos: shrunk on the phone before sending, kept on the phone after the first view.
const mem = new Map<string, string>()

function toB64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).split(',')[1] ?? '')
    r.onerror = () => rej(r.error)
    r.readAsDataURL(blob)
  })
}

export async function shrink(file: Blob, max = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close?.()
  for (const q of [0.74, 0.6, 0.45, 0.32]) {
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', q))
    if (blob && blob.size < 620000) return blob
  }
  throw new Error('TOO_BIG')
}

/** Shrinks and uploads a photo. Returns its id, to be stored on the chat message. */
export async function uploadPhoto(file: Blob, max = 1280): Promise<string> {
  const blob = await shrink(file, max)
  const id = uid(24)
  const b64 = await toB64(blob)
  await api.photoPut(token(), id, 'image/jpeg', b64)
  const url = `data:image/jpeg;base64,${b64}`
  mem.set(id, url)
  void idbSet('bozel:photo:' + id, url).catch(() => {})
  return id
}

const loading = new Map<string, Promise<string | undefined>>()
/** One request per photo, however many places show it at once. */
function load(id: string): Promise<string | undefined> {
  let p = loading.get(id)
  if (!p) {
    p = (async () => {
      let u = (await idbGet('bozel:photo:' + id).catch(() => undefined)) as string | undefined
      if (!u) {
        const r = await api.photoGet(token(), id).catch(() => null)
        if (r) { u = `data:${r.mime};base64,${r.b64}`; void idbSet('bozel:photo:' + id, u).catch(() => {}) }
      }
      if (u) mem.set(id, u)
      loading.delete(id)
      return u
    })()
    loading.set(id, p)
  }
  return p
}

export function usePhoto(id?: string): string | undefined {
  const [url, setUrl] = useState<string | undefined>(id ? mem.get(id) : undefined)
  useEffect(() => {
    if (!id) { setUrl(undefined); return }
    if (mem.has(id)) { setUrl(mem.get(id)); return }
    let live = true
    void load(id).then((u) => { if (u && live) setUrl(u) })
    return () => { live = false }
  }, [id])
  return url
}
