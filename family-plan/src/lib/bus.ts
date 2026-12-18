// Tiny message bus for toasts so non-visual code can talk to the interface.
export type ToastKind = 'ok' | 'warn' | 'info'
export interface ToastMsg { id: number; text: string; kind: ToastKind; action?: { label: string; run: () => void } }

type L = (t: ToastMsg) => void
const ls = new Set<L>()
let n = 0

export function toast(text: string, kind: ToastKind = 'info', action?: ToastMsg['action']) {
  const t = { id: ++n, text, kind, action }
  for (const l of ls) l(t)
}
export function onToast(l: L) { ls.add(l); return () => { ls.delete(l) } }

export function buzz(ms: number | number[] = 12) {
  try { navigator.vibrate?.(ms) } catch { /* not supported */ }
}
