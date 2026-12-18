import { IT } from './it'
import { IT_EXTRA } from './it-extra'

// The app is written in English and shown in Italian by default. t('English text') looks the phrase up.
export type Lang = 'it' | 'en'
export const LANGS: { id: Lang; label: string }[] = [{ id: 'it', label: 'Italiano' }, { id: 'en', label: 'English' }]

function initial(): Lang {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env
  const fallback: Lang = env?.VITE_DEFAULT_LANG === 'en' ? 'en' : env ? 'it' : 'en'
  if (typeof localStorage === 'undefined' || typeof location === 'undefined') return fallback
  try {
    const fromUrl = new URLSearchParams(location.search).get('lang')
    if (fromUrl === 'it' || fromUrl === 'en') { localStorage.setItem('bozel-lang', fromUrl); return fromUrl }
    const saved = localStorage.getItem('bozel-lang')
    if (saved === 'it' || saved === 'en') return saved
  } catch { /* private mode: use the default */ }
  return fallback
}

let lang: Lang = initial()
if (typeof document !== 'undefined') document.documentElement.lang = lang

export const getLang = (): Lang => lang
/** Dates and numbers follow the language. */
export const locale = (): string => (lang === 'it' ? 'it-IT' : 'en-GB')

/** Changing the language reloads the app, so every screen and label is rebuilt in it. */
export function setLang(next: Lang) {
  if (next === lang) return
  try { localStorage.setItem('bozel-lang', next) } catch { /* ignore */ }
  lang = next
  if (typeof location !== 'undefined') {
    const url = new URL(location.href)
    url.searchParams.delete('lang')
    location.replace(url.toString())
  }
}

export function tr(en: string, vars?: Record<string | number, string | number | null | undefined>): string {
  let s = lang === 'it' ? IT[en] ?? IT_EXTRA[en] ?? en : en
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? '') : m))
  return s
}
