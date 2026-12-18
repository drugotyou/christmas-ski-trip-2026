import { useSyncExternalStore } from 'react'

// Ideas a person has dismissed with the X. Kept on this phone only: it never hides anything for the rest of the family.
const KEY = 'bozel-hidden'
const subs = new Set<() => void>()
let cache: Set<string> | null = null

function read(): Set<string> {
  if (cache) return cache
  try { cache = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]) } catch { cache = new Set() }
  return cache
}
function write(next: Set<string>) {
  cache = next
  try { localStorage.setItem(KEY, JSON.stringify([...next])) } catch { /* private mode: keep it for this visit */ }
  subs.forEach((f) => f())
}
export const hideIdea = (id: string) => write(new Set([...read(), id]))
export const showIdeas = (prefix: string) => write(new Set([...read()].filter((x) => !x.startsWith(prefix))))
export function useHidden(): Set<string> {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, read)
}
