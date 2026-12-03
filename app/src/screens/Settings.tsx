import { useState } from 'react'
import { Avatar, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children } from '../lib/game'
import { useStore } from '../store'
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
      <Section title="שם המטבע">
        <input className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="למשל: מיזרחים" />
        <p className="text-xs text-slate-400 mt-1 px-1">רעיון: לתת לילדים לבחור את השם 🙂</p>
      </Section>

      <Section title="💵 דמי כיס ותקופת חיסכון">
        <div className="bg-slate-50 rounded-2xl p-3 grid gap-2">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 text-xs text-slate-500 items-end">
            <span /><span className="w-20 text-center">בסיס ₪/חודש</span><span className="w-20 text-center">בונוס עד ₪</span><span className="w-20 text-center">חיסכון (חודשים)</span>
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
          <Field label="ריבית שנתית %">
            <input className={inputCls} inputMode="decimal" value={Math.round(w.annualRate * 1000) / 10} onChange={(e) => setW({ ...w, annualRate: num(e.target.value) / 100 })} />
          </Field>
          <Field label="תקרת חיסכון לילד ₪">
            <input className={inputCls} inputMode="numeric" value={w.depositCap} onChange={(e) => setW({ ...w, depositCap: num(e.target.value) })} />
          </Field>
          <label className="flex items-center gap-2 mt-6">
            <input type="checkbox" checked={w.doubleAtEnd} onChange={(e) => setW({ ...w, doubleAtEnd: e.target.checked })} className="w-5 h-5 accent-indigo-600" />
            <span className="text-sm">הכפלת ריבית למי שמחזיק עד הסוף</span>
          </label>
        </div>
        <p className="text-xs text-slate-400 px-1">שינוי ריבית או הכפלה חל על חסכונות חדשים בלבד. חסכונות קיימים נשארים בתנאים שבהם נפתחו.</p>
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
