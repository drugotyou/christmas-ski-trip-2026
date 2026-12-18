import { toast } from './bus'
import { remindersFor } from './reminders'
import { getDay } from './select'
import { parisNow } from './time'

// Reminders while the app is open or recently in the background. They follow the live timeline.
// For reminders with the app fully closed, export the calendar file: its alarms belong to the phone.
const KEY = 'bozel-fired'
const PREF = 'bozel-remind'

export const remindersOn = () => { try { return localStorage.getItem(PREF) !== 'off' } catch { return true } }
export const setRemindersOn = (on: boolean) => { try { localStorage.setItem(PREF, on ? 'on' : 'off') } catch { /* ignore */ } }
export const canNotify = () => typeof Notification !== 'undefined'
export const notifyState = (): NotificationPermission | 'unsupported' => (canNotify() ? Notification.permission : 'unsupported')

export async function askNotify(): Promise<NotificationPermission | 'unsupported'> {
  if (!canNotify()) return 'unsupported'
  try { return await Notification.requestPermission() } catch { return Notification.permission }
}

export async function showNote(title: string, body: string, tag: string) {
  if (!canNotify() || Notification.permission !== 'granted') return
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg) await reg.showNotification(title, { body, tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' })
    else new Notification(title, { body, tag, icon: '/icons/icon-192.png' })
  } catch { /* the toast still shows */ }
}

function fired(): string[] { try { return JSON.parse(localStorage.getItem(KEY) || '[]') } catch { return [] } }

export function checkReminders() {
  if (!remindersOn()) return
  const now = parisNow()
  const day = getDay(now.date)
  if (!day) return
  const done = fired().filter((k) => k.startsWith(now.date))
  let changed = false
  for (const r of remindersFor(day)) {
    if (r.at > now.min || now.min - r.at > 12 || done.includes(r.key)) continue
    done.push(r.key)
    changed = true
    toast(`${r.title}. ${r.body}`, 'info')
    void showNote(r.title, r.body, r.key)
  }
  if (changed) { try { localStorage.setItem(KEY, JSON.stringify(done.slice(-80))) } catch { /* ignore */ } }
}

export function startReminders(): () => void {
  const t = setInterval(checkReminders, 30000)
  const vis = () => { if (document.visibilityState === 'visible') checkReminders() }
  document.addEventListener('visibilitychange', vis)
  setTimeout(checkReminders, 2500)
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis) }
}
