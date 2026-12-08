import { useEffect, useState } from 'react'
import { Avatar, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children } from '../lib/game'
import { api, useStore } from '../store'
import { Testing } from './Testing'
import type { Reward, Role, WalletSettings } from '../types'

const num = (v: string) => Math.max(0, Number(v) || 0)
const small = 'w-20 rounded-lg border border-slate-200 px-2 py-1.5 text-center'

/** Parents' settings: everything that used to need a code change. */
export function Settings({ onClose }: { onClose: () => void }) {
  const { state, dispatch } = useStore()
  const kids = children(state)
  const [currency, setCurrency] = useState(state.settings.currencyName)
  const [w, setW] = useState<WalletSettings>(state.settings.wallet)
  const [editReward, setEditReward] = useState<Partial<Reward> | null>(null)
  const setMember = (id: string, k: 'base' | 'bonusCap' | 'termMonths', v: number) =>
    setW((p) => ({ ...p, members: { ...p.members, [id]: { ...(p.members[id] ?? { base: 0, bonusCap: 0, termMonths: 6 }), [k]: v } } }))

  const save = () => {
    dispatch({ type: 'setSettings', currencyName: currency, wallet: w })
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title="⚙️ הגדרות">
      <ChangePin />
      <Section title="שם המטבע">
        <input className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="למשל: מיזרחים" />
        <p className="text-xs text-slate-400 mt-1 px-1">רעיון: לתת לילדים לבחור את השם 🙂</p>
      </Section>

      <Section title="💵 דמי כיס ותקופת חיסכון">
        <div className="bg-slate-50 rounded-2xl p-3 grid gap-2">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 text-xs text-slate-500 items-end">
            <span /><span className="w-20 text-center">בסיס ₪/חודש</span><span className="w-20 text-center">בונוס עד ₪</span><span className="w-20 text-center">מתנה אחרי (חודשים)</span>
          </div>
          {kids.map((k) => {
            const m = w.members[k.id] ?? { base: 0, bonusCap: 0, termMonths: 6 }
            return (
              <div key={k.id} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center">
                <span className="flex items-center gap-2"><Avatar member={k} size="sm" />{k.name}</span>
                <input className={small} inputMode="numeric" value={m.base} onChange={(e) => setMember(k.id, 'base', num(e.target.value))} />
                <input className={small} inputMode="numeric" value={m.bonusCap} onChange={(e) => setMember(k.id, 'bonusCap', num(e.target.value))} />
                <input className={small} inputMode="numeric" value={m.termMonths} onChange={(e) => setMember(k.id, 'termMonths', Math.max(1, num(e.target.value)))} />
              </div>
            )
          })}
        </div>
      </Section>

      <Section title="🏦 הבנק של אבא">
        <div className="grid grid-cols-2 gap-3">
          <Field label={`כמה ${currency} = ₪1`}>
            <input className={inputCls} inputMode="numeric" value={w.coinsPerShekel} onChange={(e) => setW({ ...w, coinsPerShekel: Math.max(1, num(e.target.value)) })} />
          </Field>
          <Field label="תקרת השקעה לילד ₪">
            <input className={inputCls} inputMode="numeric" value={w.depositCap} onChange={(e) => setW({ ...w, depositCap: num(e.target.value) })} />
          </Field>
          <Field label="🎁 מתנה מאבא עד ₪">
            <input className={inputCls} inputMode="numeric" value={w.giftCap} onChange={(e) => setW({ ...w, giftCap: num(e.target.value) })} />
          </Field>
        </div>
        <p className="text-xs text-slate-400 px-1">
          החיסכון צמוד למדד S&amp;P 500 האמיתי. מי שלא מושך עד תאריך המתנה מקבל מאבא סכום כמו שהפקיד (עד התקרה, לכל ההפקדות שמחכות למתנה).
          שינוי חל על הפקדות חדשות בלבד.
        </p>
      </Section>

      <button className={`${btnPrimary} w-full mb-6`} onClick={save}>שמירת ההגדרות</button>

      <Section title="🎁 פרסים בחנות" aside={<button className="text-indigo-600" onClick={() => setEditReward({ roles: ['teen', 'kid'], icon: '🎁' })}>+ פרס חדש</button>}>
        <div className="grid gap-2">
          {state.rewards.map((r) => (
            <button key={r.id} onClick={() => setEditReward(r)} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3 text-right">
              <span className="text-2xl">{r.icon}</span>
              <span className="flex-1">
                <span className="block font-medium">{r.title}</span>
                <span className="block text-xs text-slate-500">
                  {r.cost} {currency} · {r.onlyFor?.length ? r.onlyFor.map((id) => state.members.find((m) => m.id === id)?.name).join(', ') : r.roles.map((x) => (x === 'teen' ? 'גדולים' : 'קטנים')).join(' + ')}
                </span>
              </span>
            </button>
          ))}
        </div>
      </Section>
      {editReward && <RewardForm reward={editReward} currency={currency} onClose={() => setEditReward(null)} />}
      <Backups />
      <div className="mt-6 pt-4 border-t border-slate-200"><Testing /></div>
    </Sheet>
  )
}

function RewardForm({ reward, currency, onClose }: { reward: Partial<Reward>; currency: string; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [r, setR] = useState(reward)
  const roles = r.roles ?? []
  const toggleRole = (role: Role) => setR({ ...r, roles: roles.includes(role) ? roles.filter((x) => x !== role) : [...roles, role] })
  const kids = children(state)
  const valid = !!r.title?.trim() && (r.cost ?? 0) > 0 && roles.length > 0
  return (
    <Sheet open onClose={onClose} title={reward.id ? 'עריכת פרס' : 'פרס חדש'}>
      <div className="grid grid-cols-[4rem_1fr] gap-2">
        <Field label="אימוג'י"><input className={`${inputCls} text-center`} value={r.icon ?? ''} onChange={(e) => setR({ ...r, icon: e.target.value })} /></Field>
        <Field label="מה הפרס?"><input className={inputCls} value={r.title ?? ''} onChange={(e) => setR({ ...r, title: e.target.value })} placeholder="למשל: לישון אצל חבר" /></Field>
      </div>
      <Field label={`מחיר ב${currency}`}>
        <input className={inputCls} inputMode="numeric" value={r.cost ?? ''} onChange={(e) => setR({ ...r, cost: num(e.target.value) })} />
      </Field>
      <Field group label="למי">
        <div className="flex gap-2 flex-wrap">
          {(['kid', 'teen'] as Role[]).map((role) => (
            <button key={role} onClick={() => toggleRole(role)} className={`rounded-full px-4 py-1.5 border ${roles.includes(role) ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 opacity-60'}`}>
              {role === 'kid' ? 'קטנים' : 'גדולים'}
            </button>
          ))}
        </div>
      </Field>
      <Field group label="רק לילד מסוים? (לא חובה)">
        <div className="flex gap-2 flex-wrap">
          {kids.map((k) => {
            const on = r.onlyFor?.includes(k.id)
            return (
              <button key={k.id} onClick={() => setR({ ...r, onlyFor: on ? r.onlyFor!.filter((x) => x !== k.id) : [...(r.onlyFor ?? []), k.id] })}
                className={`flex items-center gap-2 rounded-full pl-3 pr-1 py-1 border ${on ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 opacity-60'}`}>
                <Avatar member={k} size="sm" /> {k.name}
              </button>
            )
          })}
        </div>
      </Field>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={!valid} onClick={() => {
          dispatch({ type: 'upsertReward', reward: { id: r.id, title: r.title!.trim(), icon: r.icon || '🎁', cost: r.cost!, roles, onlyFor: r.onlyFor?.length ? r.onlyFor : undefined } })
          onClose()
        }}>שמירה</button>
        {reward.id && <button className="rounded-xl bg-rose-50 text-rose-700 px-4" onClick={() => { if (confirm('למחוק את הפרס?')) { dispatch({ type: 'removeReward', rewardId: reward.id! }); onClose() } }}>מחיקה</button>}
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
    </Sheet>
  )
}

/** "🔒 My parent code": the signed-in parent changes their own PIN (current PIN first). */
function ChangePin() {
  const { state, parentId } = useStore()
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const me = state.members.find((m) => m.id === parentId)
  if (!me) return null
  const valid = /^\d{4,8}$/.test(next) && next === again && current.length >= 4
  const save = async () => {
    setBusy(true)
    const r = await api<{ ok?: boolean; error?: string }>('/api/parent/pin', { method: 'POST', json: { current, next } })
    setBusy(false)
    if (r.ok) { setMsg({ ok: true, text: '✓ הקוד הוחלף. מעכשיו נכנסים עם הקוד החדש.' }); setCurrent(''); setNext(''); setAgain(''); setOpen(false) }
    else setMsg({ ok: false, text: r.data.error ?? 'לא הצלחנו להחליף' })
  }
  const pin = (v: string, set: (v: string) => void, label: string) => (
    <label className="grid gap-1">
      <span className="text-sm font-medium">{label}</span>
      <input type="password" inputMode="numeric" autoComplete="off" maxLength={8} className={inputCls} value={v} onChange={(e) => set(e.target.value.replace(/\D/g, ''))} />
    </label>
  )
  return (
    <Section title={`🔒 קוד ההורה של ${me.name}`}>
      {msg && <div className={`text-sm rounded-xl p-2 mb-2 ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>{msg.text}</div>}
      {!open ? (
        <button className={`${btnGhost} w-full`} onClick={() => { setOpen(true); setMsg(null) }}>להחליף את הקוד שלי</button>
      ) : (
        <div className="bg-slate-50 rounded-2xl p-3 grid gap-2">
          {pin(current, setCurrent, 'הקוד הנוכחי')}
          {pin(next, setNext, 'קוד חדש (4–8 ספרות)')}
          {pin(again, setAgain, 'שוב את הקוד החדש')}
          {again.length > 0 && next !== again && <div className="text-xs text-rose-600">הקודים החדשים לא זהים</div>}
          <p className="text-xs text-slate-500">משנה רק את הקוד שלך. קוד המשפחה והטלפונים המחוברים לא משתנים. כדאי קוד שהילדים לא מכירים (לא תאריך לידה).</p>
          <div className="flex gap-2">
            <button className={`${btnPrimary} flex-1`} disabled={!valid || busy} onClick={save}>{busy ? 'שומר…' : 'להחליף'}</button>
            <button className={btnGhost} onClick={() => setOpen(false)}>ביטול</button>
          </div>
        </div>
      )}
    </Section>
  )
}

interface BackupInfo { name: string; at: number; size: number; cloud: boolean; reason: string }

/** 💾 Daily backups of the family data – where they are, "back up now", and restore. */
function Backups() {
  const [info, setInfo] = useState<{ local: string; cloud: string | null; list: BackupInfo[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [showAll, setShowAll] = useState(false)
  useEffect(() => { void api<{ local: string; cloud: string | null; list: BackupInfo[] }>('/api/backups').then((r) => r.ok && setInfo(r.data)) }, [])
  if (!info) return null
  const last = info.list[0]
  const when = (t: number) => new Date(t).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })
  const now = async () => {
    setBusy(true)
    const r = await api<{ list: BackupInfo[] }>('/api/backups', { method: 'POST', json: { action: 'now' } })
    setBusy(false)
    if (r.ok) { setInfo({ ...info, list: r.data.list }); setMsg('✓ נשמר גיבוי') }
  }
  const restore = async (b: BackupInfo) => {
    if (!confirm(`לשחזר את המצב מ-${when(b.at)}?\n\nכל מה שקרה מאז יוחלף. (לפני השחזור נשמר גיבוי של המצב הנוכחי, אז אפשר לחזור.)`)) return
    setBusy(true)
    const r = await api<{ list?: BackupInfo[]; error?: string }>('/api/backups', { method: 'POST', json: { action: 'restore', name: b.name } })
    setBusy(false)
    if (r.ok && r.data.list) { setInfo({ ...info, list: r.data.list }); setMsg(`✓ שוחזר מ-${when(b.at)}`) }
    else setMsg(r.data.error ?? 'השחזור נכשל')
  }
  const label = (b: BackupInfo) => b.reason === 'manual' ? 'ידני' : b.reason === 'before' ? 'לפני שחזור' : 'אוטומטי'
  return (
    <Section title="💾 גיבויים">
      <div className={`rounded-2xl p-3 mb-2 text-sm ${info.cloud ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900'}`}>
        <div className="font-semibold">{last ? `גיבוי אחרון: ${when(last.at)}` : 'עוד אין גיבוי'}</div>
        <div className="mt-0.5">
          {info.cloud
            ? <>☁️ כל גיבוי נשמר גם בענן (OneDrive), בתיקייה <span dir="ltr" className="font-mono text-xs break-all">{info.cloud}</span></>
            : <>⚠️ הגיבויים נשמרים רק במחשב הזה – אם הוא יתקלקל, הם ילכו איתו. כדאי להתקין OneDrive במחשב.</>}
        </div>
        <div className="text-xs opacity-75 mt-1">גיבוי אוטומטי פעם ביום · נשמרים 30 האחרונים · בלי קודים וסיסמאות</div>
      </div>
      {msg && <div className="text-sm text-emerald-700 mb-2">{msg}</div>}
      <button className={`${btnGhost} w-full mb-2`} disabled={busy} onClick={now}>💾 לגבות עכשיו</button>
      {info.list.length > 0 && (
        <details className="bg-white rounded-2xl border border-slate-200 p-3 text-sm">
          <summary className="cursor-pointer font-semibold">↩️ לשחזר מגיבוי ({info.list.length})</summary>
          <p className="text-xs text-slate-500 my-2">רק אם משהו השתבש. מחזיר את כל נתוני המשפחה (משימות, כסף, קניות, לוח) למצב של אותו רגע.</p>
          <div className="grid gap-1">
            {(showAll ? info.list : info.list.slice(0, 7)).map((b) => (
              <div key={b.name} className="flex items-center gap-2 py-1 border-b border-slate-100 last:border-0">
                <span className="flex-1">{when(b.at)} <span className="text-xs text-slate-400">· {label(b)}{b.cloud ? ' · ☁️' : ''}</span></span>
                <button disabled={busy} onClick={() => void restore(b)} className="text-xs text-indigo-600 px-2 py-1">לשחזר</button>
              </div>
            ))}
          </div>
          {info.list.length > 7 && !showAll && <button className="text-xs text-indigo-600 mt-1" onClick={() => setShowAll(true)}>לכל הגיבויים</button>}
        </details>
      )}
    </Section>
  )
}
