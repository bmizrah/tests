import { useEffect, useState } from 'react'
import { Avatar, Sheet, Toast, btnPrimary, inputCls } from './components/ui'
import { coinsOf, dayKey, hebrewDay, levelInfo, xpOf } from './lib/game'
import { clockDate } from './lib/clock'
import { ChildApp } from './screens/ChildApp'
import { ParentApp } from './screens/ParentApp'
import { StoreProvider, api, useStore } from './store'
import type { Member } from './types'

const WHO = 'family-app-who'

function Splash({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50 to-white px-4 py-16">
      <div className="max-w-sm mx-auto text-center">
        <div className="text-6xl mb-2">🏡</div>
        <h1 className="text-3xl font-extrabold mb-6">הבית שלנו</h1>
        {children}
      </div>
    </div>
  )
}

/** First visit on a device: the family code. */
function Login({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async () => {
    setBusy(true)
    const r = await api<{ error?: string }>('/api/login', { method: 'POST', json: { code } }).catch(() => null)
    setBusy(false)
    if (r?.ok) onDone()
    else setErr(r?.data.error ?? 'אין חיבור לשרת')
  }
  return (
    <Splash>
      <p className="text-slate-500 mb-4">מכשיר חדש? הקלידו את הקוד המשפחתי</p>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }} className="grid gap-3">
        <input className={`${inputCls} text-center text-lg`} type="password" autoComplete="current-password" value={code}
          onChange={(e) => { setCode(e.target.value); setErr(null) }} placeholder="קוד משפחתי" autoFocus />
        {err && <div className="text-rose-600 text-sm">{err}</div>}
        <button className={btnPrimary} disabled={!code || busy}>כניסה</button>
      </form>
    </Splash>
  )
}

function Fallback({ status, retry }: { status: string; retry: () => void }) {
  if (status === 'login') return <Login onDone={retry} />
  if (status === 'offline')
    return (
      <Splash>
        <p className="text-slate-500 mb-4">אין חיבור לשרת הבית. אולי המחשב כבוי?</p>
        <button className={btnPrimary} onClick={retry}>לנסות שוב</button>
      </Splash>
    )
  return <Splash><p className="text-slate-400">טוען…</p></Splash>
}

function PinSheet({ member, onClose, onOk }: { member: Member | null; onClose: () => void; onOk: () => void }) {
  const { enterParent, enterMember } = useStore()
  const kid = member?.role !== 'parent'
  const [pin, setPin] = useState('')
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => { setPin(''); setErr(null) }, [member])
  if (!member) return null
  const submit = async () => {
    const e = kid ? await enterMember(member.id, pin) : await enterParent(member.id, pin)
    if (e) { setErr(e); setPin('') } else onOk()
  }
  return (
    <Sheet open onClose={onClose} title={kid ? `🔑 הקוד של ${member.name}` : `🔒 ${member.name} – קוד הורה`}>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }} className="grid gap-3">
        <input className={`${inputCls} text-center text-2xl tracking-[.5em]`} inputMode="numeric" type="password" autoComplete="off"
          value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '').slice(0, 8)); setErr(null) }} autoFocus />
        {err && <div className="text-rose-600 text-sm text-center">{err}</div>}
        {kid && <p className="text-xs text-slate-500 text-center">הורה? אפשר להיכנס גם עם הקוד שלך</p>}
        <button className={btnPrimary} disabled={pin.length < 4}>כניסה</button>
      </form>
    </Sheet>
  )
}

function Picker({ onPick }: { onPick: (id: string) => void }) {
  const { state, parentId, boundId, locked } = useStore()
  const [pinFor, setPinFor] = useState<Member | null>(null)
  const needsCode = (m: Member) => (m.role === 'parent' ? parentId !== m.id : locked.includes(m.id) && boundId !== m.id)
  return (
    <Splash>
      <p className="text-slate-500 -mt-4 mb-6">מי נכנס?</p>
      <div className="grid grid-cols-2 gap-3">
        {state.members.map((m) => {
          const lvl = levelInfo(xpOf(state, m.id)).level
          return (
            <button key={m.id}
              onClick={() => (needsCode(m) ? setPinFor(m) : onPick(m.id))}
              className="bg-white rounded-3xl p-5 shadow-sm flex flex-col items-center gap-2 active:scale-95 transition">
              <Avatar member={m} size="lg" />
              <span className="font-bold text-lg">{m.name}</span>
              <span className="text-xs text-slate-500">
                {m.role === 'parent' ? 'הורה 🔒' : `${needsCode(m) ? '🔑 ' : ''}רמה ${lvl} · 🪙 ${coinsOf(state, m.id)}`}
              </span>
            </button>
          )
        })}
      </div>
      <PinSheet member={pinFor} onClose={() => setPinFor(null)} onOk={() => { onPick(pinFor!.id); setPinFor(null) }} />
    </Splash>
  )
}

function Shell() {
  const { state, parentId, exitParent, boundId, locked, error } = useStore()
  const [who, setWho] = useState<string | null>(() => {
    try { return localStorage.getItem(WHO) } catch { return null }
  })
  useEffect(() => {
    try { if (who) localStorage.setItem(WHO, who); else localStorage.removeItem(WHO) } catch { /* ignore */ }
  }, [who])

  // Coupons from the Shufersal bookmarklet, when it couldn't send them directly (it opens the app with #coupons=…).
  useEffect(() => {
    const H = '#coupons='
    if (!location.hash.startsWith(H)) return
    let c: unknown
    try { c = JSON.parse(decodeURIComponent(location.hash.slice(H.length))) } catch { c = null }
    history.replaceState(null, '', location.pathname + location.search)
    if (Array.isArray(c)) api<{ count: number }>('/api/coupons/import', { method: 'POST', json: { c } })
      .then((r) => alert(r.ok ? `🎟️ ${r.data.count} קופונים משופרסל נשמרו. אפשר לראות אותם במסך הקניות.` : 'לא הצלחנו לשמור את הקופונים'))
      .catch(() => alert('לא הצלחנו לשמור את הקופונים'))
  }, [])

  // Re-render when the date changes – phones keep the app open overnight, and daily tasks must reset in the morning.
  const [today, setToday] = useState(dayKey())
  useEffect(() => {
    const check = () => setToday(dayKey())
    const t = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check) }
  }, [])

  const member = state.members.find((m) => m.id === who)
  // Parent mode expired (or never unlocked on this device) → back to the picker.
  // A child with a code who isn't the one signed in on this device → the picker asks for the code.
  const closed = member?.role === 'parent' ? parentId !== member.id : !!member && locked.includes(member.id) && boundId !== member.id
  const back = () => {
    if (member?.role === 'parent') void exitParent()
    setWho(null)
  }
  return (
    <>
      <Toast text={error} />
      {state.sandbox && (
        <div className="sticky top-0 z-20 bg-amber-400 text-amber-950 text-center text-sm font-semibold py-1.5 px-3">
          🧪 מצב ניסיון{state.sandbox.daysAdvanced > 0
            ? ` · ⏩ ${hebrewDay(dayKey())}, ${clockDate().toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}`
            : ' – בסוף הכול יכול לחזור לאיך שהיה'}
        </div>
      )}
      <div key={today}>
        {!member || closed ? <Picker onPick={setWho} />
          : member.role === 'parent' ? <ParentApp member={member} onSwitch={back} />
          : <ChildApp key={member.id} member={member} onSwitch={back} />}
      </div>
    </>
  )
}

export default function App() {
  return (
    <StoreProvider fallback={(status, retry) => <Fallback status={status} retry={retry} />}>
      <Shell />
    </StoreProvider>
  )
}
