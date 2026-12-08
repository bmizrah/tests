import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// A phone keeps the app open for days. When the server has a newer version, reload by itself
// (checked when the app comes back to the screen, and every few minutes) – no need to close and reopen.
const mine = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src')
async function checkVersion() {
  if (!mine || document.visibilityState !== 'visible') return
  try {
    const html = await fetch('/', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''))
    const latest = html.match(/src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1]
    if (latest && latest !== mine) location.reload()
  } catch { /* offline – try again later */ }
}
document.addEventListener('visibilitychange', () => void checkVersion())
setInterval(() => void checkVersion(), 5 * 60_000)

// 🔔 The service worker only shows notifications (no offline cache) – see public/sw.js.
if ('serviceWorker' in navigator && window.isSecureContext) void navigator.serviceWorker.register('/sw.js').catch(() => {})
