import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import { toast } from './lib/bus'
import { applyTheme } from './lib/theme'
import { boot } from './sync/store'
import '@fontsource-variable/inter'
import './styles.css'
import { tr } from './i18n'

applyTheme()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
void boot()

// Keep the whole app on the phone so it opens with no signal.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const had = !!navigator.serviceWorker.controller
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}) })
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) toast(tr('A newer version is ready.'), 'info', { label: tr('Reload'), run: () => location.reload() })
  })
}
