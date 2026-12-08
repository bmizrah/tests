import { useState } from 'react'
import { Avatar, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children } from '../lib/game'
import { useStore } from '../store'
import type { Reward, Role } from '../types'

const num = (v: string) => Math.max(0, Number(v) || 0)

/** 🎁 Parent: the reward shop – what the kids can buy with their coins, how much it costs, and how often it is bought. */
export function RewardsManager() {
  const { state } = useStore()
  const [edit, setEdit] = useState<Partial<Reward> | null>(null)
  const [ideas, setIdeas] = useState(false)
  const fresh = REWARD_IDEAS.filter((r) => !state.rewards.some((x) => x.title === r.title))
  const cur = state.settings.currencyName
  const bought = (id: string) => state.purchases.filter((p) => p.rewardId === id).length
  const pts = state.tasks.filter((t) => t.active && t.kind !== 'homework').map((t) => t.points).sort((a, b) => a - b)
  const typical = pts.length ? pts[Math.floor(pts.length / 2)] : 0
  const list = [...state.rewards].sort((a, b) => a.cost - b.cost)
  return (
    <>
      <Section title="🎁 חנות הפרסים" aside={<button className="text-indigo-600 font-semibold" onClick={() => setEdit({ roles: ['teen', 'kid'], icon: '🎁' })}>+ פרס חדש</button>}>
        <p className="text-xs text-slate-500 mb-2 px-1">
          על זה הילדים מוציאים את ה{cur} שהרוויחו במשימות. לוחצים על פרס כדי לשנות או למחוק.
          {typical > 0 && <> משימה רגילה שווה בערך <b>{typical}</b> {cur}.</>}
        </p>
        <div className="grid gap-2">
          {list.length === 0 && <Empty>עוד אין פרסים – הוסיפו את הראשון</Empty>}
          {list.map((r) => {
            const n = bought(r.id)
            return (
              <button key={r.id} onClick={() => setEdit(r)} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3 text-right">
                <span className="text-2xl">{r.icon}</span>
                <span className="flex-1">
                  <span className="block font-medium">{r.title}</span>
                  <span className="block text-xs text-slate-500">
                    {r.onlyFor?.length ? r.onlyFor.map((id) => state.members.find((m) => m.id === id)?.name).join(', ') : r.roles.map((x) => (x === 'teen' ? 'גדולים' : 'קטנים')).join(' + ')}
                    {typical > 0 && ` · כ-${Math.max(1, Math.round(r.cost / typical))} משימות`}
                  </span>
                </span>
                <span className="text-left">
                  <span className="block font-bold text-amber-600">🪙 {r.cost}</span>
                  <span className={`block text-[11px] ${n ? 'text-emerald-600' : 'text-slate-400'}`}>{n === 1 ? 'נקנה פעם אחת' : n ? `נקנה ${n} פעמים` : 'עוד לא נקנה'}</span>
                </span>
              </button>
            )
          })}
        </div>
      </Section>
      {fresh.length > 0 && (
        <button onClick={() => setIdeas(true)} className="w-full mb-6 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 text-amber-900 font-semibold py-3">
          💡 רעיונות לפרסים לפי גיל ({fresh.length})
        </button>
      )}
      {ideas && <IdeasSheet ideas={fresh} onClose={() => setIdeas(false)} />}
      {edit && <RewardForm reward={edit} currency={cur} onClose={() => setEdit(null)} />}
    </>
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

type Idea = Omit<Reward, 'id'>
const idea = (icon: string, title: string, cost: number, roles: Role[] = ['kid', 'teen']): Idea => ({ icon, title, cost, roles })

/** Ready-made rewards by age – experiences and privileges more than things. Prices fit a usual task of ~10–20 coins. */
export const REWARD_IDEAS: Idea[] = [
  // the younger ones
  idea('📖', 'עוד סיפור לפני השינה', 25, ['kid']),
  idea('🛁', 'אמבטיית קצף עם צעצועים', 40, ['kid']),
  idea('👑', 'מלך / מלכת הבית ליום – בוחר/ת ארוחה ומוזיקה', 120, ['kid']),
  idea('🏕️', 'לילה באוהל בסלון', 150, ['kid']),
  idea('🎨', 'ערכת יצירה חדשה', 180, ['kid']),
  idea('🛝', 'אחר צהריים בגן שעשועים לבחירה', 90, ['kid']),
  // everyone
  idea('🎲', 'בוחר/ת את משחק הקופסה של הערב', 40),
  idea('🎧', 'בוחר/ת את המוזיקה באוטו לשבוע', 60),
  idea('⏰', 'ללכת לישון חצי שעה מאוחר יותר', 60),
  idea('🍦', 'יציאה לגלידה', 80),
  idea('🧑‍🍳', 'אופים / מבשלים יחד מתכון לבחירה', 100),
  idea('🛌', 'לישון אצל חבר/ה', 180),
  idea('🏖️', 'יום בלי מטלות', 250),
  idea('🎳', 'יציאה לבחירה: באולינג / לייזר טאג / חדר בריחה', 600),
  // the older ones
  idea('🎮', 'שעה נוספת של משחקים במחשב / בקונסולה', 80, ['teen']),
  idea('😴', 'לישון בשבת כמה שרוצים בלי שמעירים', 70, ['teen']),
  idea('🍿', 'ערב סרט בבית עם חברים', 200, ['teen']),
  idea('🍔', 'ארוחה בחוץ עם חבר/ה – עלינו', 300, ['teen']),
  idea('🛍️', 'שובר ₪50 לחנות שבוחרים', 400, ['teen']),
]

function IdeasSheet({ ideas, onClose }: { ideas: Idea[]; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const cur = state.settings.currencyName
  const [picked, setPicked] = useState<Set<string>>(() => new Set(ideas.map((i) => i.title)))
  const groups: [string, (i: Idea) => boolean][] = [
    ['🧒 לקטנים', (i) => i.roles.length === 1 && i.roles[0] === 'kid'],
    ['👨‍👩‍👧‍👦 לכולם', (i) => i.roles.length === 2],
    ['🧑 לגדולים', (i) => i.roles.length === 1 && i.roles[0] === 'teen'],
  ]
  const toggle = (t: string) => setPicked((p) => { const n = new Set(p); if (n.has(t)) n.delete(t); else n.add(t); return n })
  const add = () => {
    ideas.filter((i) => picked.has(i.title)).forEach((reward) => dispatch({ type: 'upsertReward', reward }))
    onClose()
  }
  return (
    <Sheet open onClose={onClose} title="💡 רעיונות לפרסים">
      <p className="text-sm text-slate-500 mb-3">מסמנים מה מתאים לכם ומוסיפים. אחר כך אפשר לשנות מחיר או למחוק כל פרס. רוב הפרסים הם חוויות וזמן יחד – לא עוד דברים.</p>
      {groups.map(([title, f]) => {
        const list = ideas.filter(f)
        if (!list.length) return null
        return (
          <div key={title} className="mb-4">
            <div className="text-sm font-bold text-slate-600 mb-1.5">{title}</div>
            <div className="grid gap-1.5">
              {list.map((i) => {
                const on = picked.has(i.title)
                return (
                  <button key={i.title} onClick={() => toggle(i.title)}
                    className={`text-right rounded-2xl border p-2.5 flex items-center gap-3 ${on ? 'bg-indigo-50 border-indigo-300' : 'bg-white border-slate-200 opacity-60'}`}>
                    <span className={`w-5 h-5 rounded-md border-2 flex items-center justify-center text-xs ${on ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300'}`}>{on ? '✓' : ''}</span>
                    <span className="text-xl">{i.icon}</span>
                    <span className="flex-1 text-sm font-medium">{i.title}</span>
                    <span className="text-sm font-bold text-amber-600 whitespace-nowrap">🪙 {i.cost}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      <div className="flex gap-2 sticky bottom-0 bg-white pt-2">
        <button className={`${btnPrimary} flex-1`} disabled={!picked.size} onClick={add}>להוסיף {picked.size} פרסים לחנות</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
      <p className="text-[11px] text-slate-400 mt-2">המחירים ב{cur}.</p>
    </Sheet>
  )
}
