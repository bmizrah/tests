/** 🔔 Browser side of phone notifications: support check, permission, subscribe / unsubscribe this phone. */
import { api } from '../store'

export type PushKind = 'approvals' | 'mine' | 'activities' | 'evening' | 'rides' | 'family'

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** 'ok' | 'ios-install' (iPhone: works only from the home-screen app) | 'insecure' | 'unsupported' */
export function pushSupport(): 'ok' | 'ios-install' | 'insecure' | 'unsupported' {
  if (!window.isSecureContext) return 'insecure'
  if (isIOS() && !isStandalone()) return 'ios-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return 'ok'
}

const b64 = (s: string) => {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const raw = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration('/')) ?? navigator.serviceWorker.register('/sw.js')
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null
  const reg = await navigator.serviceWorker.getRegistration('/')
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** Ask permission (must come from a tap) and register this phone for `memberId`. Returns an error text or null. */
export async function enablePush(memberId: string, off: PushKind[] = []): Promise<string | null> {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm === 'denied'
    ? 'ההתראות חסומות בטלפון הזה. צריך לאשר אותן בהגדרות של הדפדפן / הטלפון, ואז לנסות שוב.'
    : 'לא אושר. אפשר לנסות שוב.'
  const reg = await registration()
  // Don't wait forever if the service worker never becomes active (seen on some Android phones).
  await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('service worker לא נטען')), 15000))])
  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    const k = await api<{ key: string }>('/api/push')
    if (!k.ok) return 'אין חיבור לשרת'
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.data.key) })
  }
  const r = await api<{ error?: string }>('/api/push', { method: 'POST', json: { action: 'on', sub: sub.toJSON(), memberId, off } })
  return r.ok ? null : r.data.error ?? 'לא נשמר'
}

export async function savePushPrefs(memberId: string, off: PushKind[]) {
  const sub = await currentSubscription()
  if (!sub) return 'ההתראות לא פעילות'
  const r = await api<{ error?: string }>('/api/push', { method: 'POST', json: { action: 'on', sub: sub.toJSON(), memberId, off } })
  return r.ok ? null : r.data.error ?? 'לא נשמר'
}

export async function pushInfo(): Promise<{ memberId?: string; off?: PushKind[] } | null> {
  const sub = await currentSubscription()
  if (!sub) return null
  const r = await api<{ memberId?: string; off?: PushKind[] }>('/api/push', { method: 'POST', json: { action: 'get', sub: sub.toJSON() } })
  return r.ok ? r.data : null
}

export async function testPush() {
  const sub = await currentSubscription()
  if (!sub) return false
  const r = await api<{ ok: boolean }>('/api/push', { method: 'POST', json: { action: 'test', sub: sub.toJSON() } })
  return r.ok && r.data.ok
}

export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return
  await api('/api/push', { method: 'POST', json: { action: 'off', sub: sub.toJSON() } })
  await sub.unsubscribe().catch(() => {})
}
