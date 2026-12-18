import { useSyncExternalStore } from 'react'
import { parisNow } from './time'
import { tr } from '../i18n'

// Three looks: snow (day), evening (dark) and sun (maximum contrast for glare on the slopes).
export type ThemeMode = 'auto' | 'light' | 'dark' | 'sun'
const KEY = 'bozel-theme'
const subs = new Set<() => void>()
const BAR = { light: '#f1f5f7', dark: '#0c1411', sun: '#ffffff' }

export function getMode(): ThemeMode {
  try { return (localStorage.getItem(KEY) as ThemeMode) || 'auto' } catch { return 'auto' }
}
export function resolveTheme(mode: ThemeMode = getMode()): 'light' | 'dark' | 'sun' {
  if (mode !== 'auto') return mode
  const { min } = parisNow()
  const evening = min >= 17 * 60 + 30 || min < 7 * 60
  const system = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
  return evening || system ? 'dark' : 'light'
}
export function applyTheme(mode: ThemeMode = getMode()) {
  const t = resolveTheme(mode)
  const root = document.documentElement
  if (t === 'light') delete root.dataset.theme
  else root.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[t])
}
export function setMode(mode: ThemeMode) {
  try { localStorage.setItem(KEY, mode) } catch { /* private mode */ }
  applyTheme(mode)
  for (const s of subs) s()
}
export function useThemeMode(): ThemeMode {
  return useSyncExternalStore((fn) => { subs.add(fn); return () => { subs.delete(fn) } }, getMode)
}
export const THEME_LABEL: Record<ThemeMode, string> = { auto: tr('Auto'), light: tr('Snow'), dark: tr('Evening'), sun: tr('Sun') }
