import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { reducer, type Action } from './logic/reducer'
import type { AppState } from './types'
import { syncClock } from './lib/clock'

export { MENTOR_PARTNER_POINTS, MENTOR_POINTS, STUDY_SESSION_POINTS } from './logic/reducer'

/**
 * Talks to the family server. Changes are applied on screen immediately, sent to the server,
 * and every device receives the server's state over a live event stream.
 */
type Status = 'loading' | 'login' | 'ready' | 'offline'

interface Store {
  state: AppState
  /** Applies the action at once; resolves true when the server took it (false: it said why, and the screen was refreshed). */
  dispatch: (a: Action) => Promise<boolean>
  parentId: string | null
  enterParent: (memberId: string, pin: string) => Promise<string | null>
  exitParent: () => Promise<void>
  /** 🔑 The child this device signed in as, and the children who have a code. */
  boundId: string | null
  locked: string[]
  /** Opens a child with their code (or a parent's PIN); null = ok, else the error. */
  enterMember: (memberId: string, pin: string) => Promise<string | null>
  /** Re-reads who this device is signed in as (after codes change). */
  refreshMe: () => Promise<void>
  error: string | null
}

const Ctx = createContext<Store | null>(null)

interface Me { parentId: string | null; memberId?: string | null; locked?: string[] }

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: init?.json !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  })
  const data = (await res.json().catch(() => ({}))) as T
  return { ok: res.ok, status: res.status, data }
}

export function StoreProvider({ children, fallback }: { children: ReactNode; fallback: (s: Status, retry: () => void) => ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [state, setState] = useState<AppState | null>(null)
  const [parentId, setParentId] = useState<string | null>(null)
  const [boundId, setBoundId] = useState<string | null>(null)
  const [locked, setLocked] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const rev = useRef(-1)
  syncClock(state) // test mode can move the app's clock – set it before anything below renders
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let es: EventSource | null = null
    let cancelled = false
    ;(async () => {
      try {
        const me = await api<Me>('/api/me')
        if (cancelled) return
        if (me.status === 401) return setStatus('login')
        if (!me.ok) return setStatus('offline')
        setParentId(me.data.parentId)
        setBoundId(me.data.memberId ?? null)
        setLocked(me.data.locked ?? [])
        es = new EventSource('/api/events')
        es.addEventListener('state', (e) => {
          const msg = JSON.parse((e as MessageEvent).data) as { rev: number; state: AppState }
          if (msg.rev >= rev.current) {
            rev.current = msg.rev
            setState(msg.state)
            setStatus('ready')
          }
        })
        es.onerror = async () => {
          // EventSource reconnects by itself; just check whether we were signed out.
          const r = await api('/api/me').catch(() => null)
          if (r?.status === 401) { es?.close(); setStatus('login') }
        }
      } catch {
        if (!cancelled) setStatus('offline')
      }
    })()
    return () => { cancelled = true; es?.close() }
  }, [attempt])

  const flashError = (msg: string) => {
    setError(msg)
    setTimeout(() => setError(null), 4500)
  }

  const refreshMe = useCallback(async () => {
    const me = await api<Me>('/api/me').catch(() => null)
    if (!me?.ok) return
    setParentId(me.data.parentId)
    setBoundId(me.data.memberId ?? null)
    setLocked(me.data.locked ?? [])
  }, [])

  const dispatch = useCallback((a: Action) => {
    setState((s) => (s ? reducer(s, a) : s)) // optimistic
    const refresh = () => api<{ rev: number; state: AppState }>('/api/state').then((x) => { if (x.ok) { rev.current = x.data.rev; setState(x.data.state) } }).catch(() => {})
    return api<{ error?: string; code?: string }>('/api/action', { method: 'POST', json: { action: a } })
      .then((r) => {
        if (r.ok) return true
        if (r.status === 401) setStatus('login')
        else { flashError(r.data.error ?? 'הפעולה נכשלה'); void refresh(); if (r.data.code === 'member') void refreshMe() }
        return false
      })
      .catch(() => { flashError('אין חיבור לשרת הבית – זה לא נשלח'); void refresh(); return false })
  }, [refreshMe])

  const enterMember = useCallback(async (memberId: string, pin: string) => {
    const r = await api<{ memberId?: string; error?: string }>('/api/member', { method: 'POST', json: { memberId, pin } })
    if (r.ok) { setBoundId(memberId); return null }
    return r.status === 429 ? (r.data.error ?? 'יותר מדי ניסיונות') : (r.data.error ?? 'שגיאה')
  }, [])

  const enterParent = useCallback(async (memberId: string, pin: string) => {
    const r = await api<{ parentId?: string; error?: string }>('/api/parent', { method: 'POST', json: { memberId, pin } })
    if (r.ok) { setParentId(memberId); return null }
    return r.data.error ?? 'שגיאה'
  }, [])

  const exitParent = useCallback(async () => {
    setParentId(null)
    await api('/api/parent', { method: 'DELETE' }).catch(() => {})
  }, [])

  if (status !== 'ready' || !state) return <>{fallback(status, () => { setStatus('loading'); setAttempt((n) => n + 1) })}</>
  return <Ctx.Provider value={{ state, dispatch, parentId, enterParent, exitParent, boundId, locked, enterMember, refreshMe, error }}>{children}</Ctx.Provider>
}

export function useStore() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useStore outside StoreProvider')
  return v
}
