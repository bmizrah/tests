import { useState } from 'react'
import { Avatar, BottomNav, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { children, rotationOwner } from '../lib/game'
import { useStore } from '../store'
import type { Member, Task, TaskKind } from '../types'
import { Family } from './Family'
import { Shopping } from './Shopping'

type TabId = 'approve' | 'tasks' | 'groceries' | 'family'

const KIND_LABEL: Record<TaskKind, string> = {
  routine: 'שגרה',
  rotation: 'תורנות מתחלפת',
  oneoff: 'משימה חד-פעמית',
  bounty: 'משימה פתוחה (באונטי)',
  homework: 'לימודים',
}

export function ParentApp({ member, onSwitch }: { member: Member; onSwitch: () => void }) {
  const { state } = useStore()
  const [tab, setTab] = useState<TabId>('approve')
  const pendingCount =
    state.completions.filter((c) => c.status === 'pending').length + state.purchases.filter((p) => p.status === 'requested').length

  return (
    <div className="min-h-screen pb-24 bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-4 py-4">
        <div className="max-w-xl mx-auto flex items-center gap-3">
          <Avatar member={member} />
          <div className="flex-1">
            <div className="font-bold text-lg">שלום {member.name}</div>
            <div className="text-sm text-slate-500">מצב הורה</div>
          </div>
          <button onClick={onSwitch} className="text-xs bg-slate-100 rounded-full px-3 py-1.5">החלפה</button>
        </div>
      </header>
      <main className="max-w-xl mx-auto px-4 pt-5">
        {tab === 'approve' && <Approvals />}
        {tab === 'tasks' && <Tasks member={member} />}
        {tab === 'groceries' && <Shopping member={member} isParent />}
        {tab === 'family' && (<><Family /><GoalEditor /></>)}
      </main>
      <BottomNav active={tab} onChange={setTab} tabs={[
        { id: 'approve', label: 'אישורים', icon: '✔️', badge: pendingCount },
        { id: 'tasks', label: 'משימות', icon: '📋' },
        { id: 'groceries', label: 'קניות', icon: '🛒', badge: state.shopping.items.length },
        { id: 'family', label: 'משפחה', icon: '🏠' },
      ]} />
    </div>
  )
}

function Approvals() {
  const { state, dispatch } = useStore()
  const byId = (id: string) => state.members.find((m) => m.id === id)!
  const pending = state.completions.filter((c) => c.status === 'pending')
  const requests = state.purchases.filter((p) => p.status === 'requested')
  const cur = state.settings.currencyName

  return (
    <>
      <Section title="משימות לאישור" aside={pending.length || undefined}>
        <div className="grid gap-2">
          {pending.length === 0 && <Empty>אין מה לאשר כרגע ☕</Empty>}
          {pending.map((c) => {
            const m = byId(c.memberId)
            const partner = c.partnerId ? byId(c.partnerId) : undefined
            return (
              <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
                <Avatar member={m} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{c.title}</div>
                  <div className="text-sm text-slate-500">
                    {m.name}{partner && ` ← עזר ל${partner.name}`} · +{c.points} {cur}
                  </div>
                </div>
                <button onClick={() => dispatch({ type: 'review', completionId: c.id, approve: false })} className="w-10 h-10 rounded-full bg-slate-100" aria-label="דחייה">✕</button>
                <button onClick={() => dispatch({ type: 'review', completionId: c.id, approve: true })} className="w-10 h-10 rounded-full bg-emerald-500 text-white" aria-label="אישור">✓</button>
              </div>
            )
          })}
        </div>
      </Section>
      <Section title="פרסים לחלוקה" aside={requests.length || undefined}>
        <div className="grid gap-2">
          {requests.length === 0 && <Empty>אין בקשות פתוחות</Empty>}
          {requests.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
              <Avatar member={byId(p.memberId)} />
              <div className="flex-1">
                <div className="font-semibold">{p.title}</div>
                <div className="text-sm text-slate-500">{byId(p.memberId).name} · {p.cost} {cur}</div>
              </div>
              <button onClick={() => dispatch({ type: 'cancelPurchase', purchaseId: p.id })} className="text-sm text-slate-500 px-2">החזר</button>
              <button onClick={() => dispatch({ type: 'grant', purchaseId: p.id })} className="rounded-full bg-amber-400 px-3 py-2 text-sm font-semibold">ניתן 🎁</button>
            </div>
          ))}
        </div>
      </Section>
    </>
  )
}

function Tasks({ member }: { member: Member }) {
  const { state, dispatch } = useStore()
  const [open, setOpen] = useState(false)
  const kids = children(state)
  const name = (id: string) => state.members.find((m) => m.id === id)?.name ?? ''
  const groups = (['routine', 'rotation', 'oneoff', 'bounty', 'homework'] as TaskKind[])
    .map((k) => ({ k, list: state.tasks.filter((t) => t.active && t.kind === k) }))
    .filter((g) => g.list.length)

  const who = (t: Task) => {
    if (t.kind === 'rotation') return `השבוע: ${name(rotationOwner(t) ?? '')} · סבב: ${t.assignees.map(name).join(' ← ')}`
    if (t.kind === 'bounty') return t.assignees.length ? t.assignees.map(name).join(', ') : 'פתוח לכולם'
    return t.assignees.length === kids.length ? 'כל הילדים' : t.assignees.map(name).join(', ')
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className={`${btnPrimary} w-full mb-5`}>+ משימה חדשה</button>
      {groups.map(({ k, list }) => (
        <Section key={k} title={KIND_LABEL[k]}>
          <div className="grid gap-2">
            {list.map((t) => (
              <div key={t.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3">
                <span className="text-2xl">{t.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{t.title} <span className="text-sm font-normal text-slate-500">+{t.points}</span></div>
                  <div className="text-xs text-slate-500 truncate">
                    {who(t)}{t.recurrence === 'daily' ? ' · יומי' : t.recurrence === 'weekly' ? ' · שבועי' : ''}{t.needsApproval ? ' · באישור' : ''}{t.dueDate ? ` · עד ${t.dueDate}` : ''}
                  </div>
                </div>
                <button onClick={() => confirm(`להסיר את "${t.title}"?`) && dispatch({ type: 'archiveTask', taskId: t.id })}
                  className="text-slate-400 text-sm px-2" aria-label="הסרה">🗑️</button>
              </div>
            ))}
          </div>
        </Section>
      ))}
      <NewTask open={open} onClose={() => setOpen(false)} kids={kids} createdBy={member.id} />
    </>
  )
}

const ICONS = ['🧹', '🍽️', '🗑️', '🧺', '🛏️', '🐶', '🌱', '🚗', '🛒', '📚', '🎒', '🧽', '🕯️', '⭐']

function NewTask({ open, onClose, kids, createdBy }: { open: boolean; onClose: () => void; kids: Member[]; createdBy: string }) {
  const { dispatch } = useStore()
  const blank = { title: '', icon: '🧹', points: 10, kind: 'oneoff' as Exclude<TaskKind, 'homework'>, recurrence: 'once' as Task['recurrence'], assignees: kids.map((k) => k.id), needsApproval: true }
  const [f, setF] = useState(blank)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))
  const toggle = (id: string) => set('assignees', f.assignees.includes(id) ? f.assignees.filter((x) => x !== id) : [...f.assignees, id])
  const close = () => { setF(blank); onClose() }

  const setKind = (kind: typeof f.kind) =>
    setF((p) => ({ ...p, kind, recurrence: kind === 'routine' || kind === 'rotation' ? (p.recurrence === 'once' ? 'daily' : p.recurrence) : 'once' }))

  return (
    <Sheet open={open} onClose={close} title="משימה חדשה">
      <Field label="מה המשימה?">
        <input className={inputCls} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="למשל: להאכיל את הכלב" />
      </Field>
      <Field group label="אייקון">
        <div className="flex flex-wrap gap-1">
          {ICONS.map((i) => (
            <button key={i} onClick={() => set('icon', i)} className={`w-10 h-10 rounded-xl text-xl ${f.icon === i ? 'bg-indigo-100 ring-2 ring-indigo-400' : 'bg-slate-50'}`}>{i}</button>
          ))}
        </div>
      </Field>
      <Field label="סוג">
        <select className={inputCls} value={f.kind} onChange={(e) => setKind(e.target.value as typeof f.kind)}>
          <option value="oneoff">{KIND_LABEL.oneoff}</option>
          <option value="routine">{KIND_LABEL.routine} – לכל ילד שנבחר</option>
          <option value="rotation">{KIND_LABEL.rotation} – מתחלפת כל שבוע</option>
          <option value="bounty">{KIND_LABEL.bounty} – הראשון לוקח</option>
        </select>
      </Field>
      {(f.kind === 'routine' || f.kind === 'rotation') && (
        <Field group label="תדירות">
          <div className="grid grid-cols-2 gap-2">
            {(['daily', 'weekly'] as const).map((r) => (
              <button key={r} onClick={() => set('recurrence', r)} className={`rounded-xl py-2 border ${f.recurrence === r ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
                {r === 'daily' ? 'כל יום' : 'פעם בשבוע'}
              </button>
            ))}
          </div>
        </Field>
      )}
      <Field group label={f.kind === 'rotation' ? 'מי בסבב (לפי סדר הלחיצה)' : f.kind === 'bounty' ? 'למי פתוח (ריק = לכולם)' : 'למי'}>
        <div className="flex gap-2 flex-wrap">
          {kids.map((k) => {
            const idx = f.assignees.indexOf(k.id)
            return (
              <button key={k.id} onClick={() => toggle(k.id)}
                className={`flex items-center gap-2 rounded-full pl-3 pr-1 py-1 border ${idx >= 0 ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 opacity-60'}`}>
                <Avatar member={k} size="sm" /> {k.name}{f.kind === 'rotation' && idx >= 0 ? ` (${idx + 1})` : ''}
              </button>
            )
          })}
        </div>
      </Field>
      <Field label={`נקודות: ${f.points}`}>
        <input type="range" min={5} max={100} step={5} value={f.points} onChange={(e) => set('points', Number(e.target.value))} className="w-full accent-indigo-600" />
      </Field>
      <label className="flex items-center gap-2 mb-5">
        <input type="checkbox" checked={f.needsApproval} onChange={(e) => set('needsApproval', e.target.checked)} className="w-5 h-5 accent-indigo-600" />
        <span>דורש אישור הורה</span>
      </label>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`}
          disabled={!f.title.trim() || (f.kind !== 'bounty' && f.assignees.length === 0)}
          onClick={() => {
            dispatch({ type: 'addTask', task: { ...f, title: f.title.trim(), createdBy } })
            close()
          }}>שמירה</button>
        <button className={btnGhost} onClick={close}>ביטול</button>
      </div>
    </Sheet>
  )
}

function GoalEditor() {
  const { state, dispatch } = useStore()
  const g = state.settings.goal
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(g.title)
  const [icon, setIcon] = useState(g.icon)
  const [target, setTarget] = useState(g.target)
  return (
    <div className="grid gap-2 mb-6">
      <button className={btnGhost} onClick={() => setOpen(true)}>🎯 עריכת המטרה המשפחתית</button>
      <button className="text-xs text-slate-400 py-2" onClick={() => confirm('לאפס את כל הנתונים לנתוני ההתחלה?') && dispatch({ type: 'reset' })}>
        איפוס נתוני הדגמה
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="המטרה המשפחתית">
        <Field label="מה המטרה?"><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="אימוג'י"><input className={inputCls} value={icon} onChange={(e) => setIcon(e.target.value)} /></Field>
        <Field label="כמה נקודות צריך ביחד?"><input type="number" className={inputCls} value={target} onChange={(e) => setTarget(Number(e.target.value))} /></Field>
        <div className="flex gap-2">
          <button className={`${btnPrimary} flex-1`} onClick={() => { dispatch({ type: 'setGoal', goal: { title, icon, target }, reset: false }); setOpen(false) }}>עדכון</button>
          <button className={btnGhost} onClick={() => { dispatch({ type: 'setGoal', goal: { title, icon, target }, reset: true }); setOpen(false) }}>מטרה חדשה (מאפס)</button>
        </div>
      </Sheet>
    </div>
  )
}
