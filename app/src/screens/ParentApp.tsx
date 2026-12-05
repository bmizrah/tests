import { useState } from 'react'
import { Avatar, BottomNav, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { DAY_LETTERS, children, daysLabel, rotationOwner } from '../lib/game'
import { useStore } from '../store'
import type { Member, Task, TaskKind } from '../types'
import { Family } from './Family'
import { agePack } from '../agePack'
import { LIBRARY, LIBRARY_CATS, sameTitle, type LibraryItem } from '../taskLibrary'
import { Settings } from './Settings'
import { Shopping } from './Shopping'
import { Testing } from './Testing'
import { ParentWallets } from './Wallet'

type TabId = 'approve' | 'tasks' | 'wallets' | 'groceries' | 'family'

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
  const [settingsOpen, setSettingsOpen] = useState(false)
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
          <button onClick={() => setSettingsOpen(true)} className="w-9 h-9 rounded-full bg-slate-100" aria-label="הגדרות">⚙️</button>
          <button onClick={onSwitch} className="text-xs bg-slate-100 rounded-full px-3 py-1.5">החלפה</button>
        </div>
      </header>
      {settingsOpen && <Settings onClose={() => setSettingsOpen(false)} />}
      <main className="max-w-xl mx-auto px-4 pt-5">
        {tab === 'approve' && <Approvals />}
        {tab === 'tasks' && <Tasks member={member} />}
        {tab === 'wallets' && <ParentWallets />}
        {tab === 'groceries' && <Shopping member={member} isParent />}
        {tab === 'family' && (<><Family /><GoalEditor /><Testing /></>)}
      </main>
      <BottomNav active={tab} onChange={setTab} tabs={[
        { id: 'approve', label: 'אישורים', icon: '✔️', badge: pendingCount },
        { id: 'tasks', label: 'משימות', icon: '📋' },
        { id: 'wallets', label: 'ארנקים', icon: '💰' },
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

type TaskView = 'kind' | 'child' | 'library'
type NewTaskTemplate = Partial<Omit<Task, 'id' | 'active' | 'createdAt'>>

/** A library item → a prefilled new task: the right kids by age, age-adjusted points. */
function fromLibrary(item: LibraryItem, kids: Member[]): NewTaskTemplate {
  const fits = kids.filter((k) => item.for === 'all' || k.role === item.for)
  const [teenPts, kidPts] = item.points
  const base = item.for === 'kid' ? kidPts : teenPts
  const pointsFor = teenPts !== kidPts ? Object.fromEntries(fits.filter((k) => k.role === 'kid').map((k) => [k.id, kidPts])) : undefined
  return {
    title: item.title, icon: item.icon, kind: item.kind, recurrence: item.recurrence, points: base,
    pointsFor: pointsFor && Object.keys(pointsFor).length && base !== kidPts ? pointsFor : undefined,
    assignees: item.kind === 'bounty' && item.for === 'all' ? [] : fits.map((k) => k.id),
    needsApproval: !!item.needsApproval, days: item.days,
  }
}

function Tasks({ member }: { member: Member }) {
  const { state, dispatch } = useStore()
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [template, setTemplate] = useState<NewTaskTemplate | undefined>()
  const [view, setView] = useState<TaskView>('kind')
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
  const freq = (t: Task) =>
    t.recurrence === 'daily' ? ` · ${daysLabel(t.days) || 'כל יום'}` : t.recurrence === 'weekly' ? ' · פעם בשבוע' : ''
  const pointsLabel = (t: Task) => {
    const values = [t.points, ...Object.values(t.pointsFor ?? {})]
    const lo = Math.min(...values), hi = Math.max(...values)
    return lo === hi ? `+${lo}` : `+${lo}–${hi}`
  }
  const addPack = () => {
    if (!confirm('להוסיף 8 משימות מותאמות גיל? (אפשר לערוך או למחוק כל אחת אחר כך)')) return
    const teens = kids.filter((k) => k.role === 'teen').map((k) => k.id)
    const young = kids.filter((k) => k.role === 'kid').map((k) => k.id)
    dispatch({ type: 'addTasks', tasks: agePack(teens, young, member.id) })
  }

  const openNew = (tpl?: NewTaskTemplate) => { setTemplate(tpl); setEditing('new') }
  const row = (t: Task, extra?: string) => (
    <div key={t.id} className="bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3 overflow-hidden">
      <button onClick={() => setEditing(t)} className="flex-1 min-w-0 overflow-hidden flex items-center gap-3 text-right">
        <span className="text-2xl">{t.icon}</span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold">{t.title} <span className="text-sm font-normal text-slate-500">{pointsLabel(t)}</span></span>
          <span className="block text-xs text-slate-500 truncate">
            {extra ?? who(t)}{freq(t)}{t.needsApproval ? ' · באישור' : ''}{t.dueDate ? ` · עד ${t.dueDate}` : ''}
          </span>
        </span>
      </button>
      <button onClick={() => confirm(`להסיר את "${t.title}"?`) && dispatch({ type: 'archiveTask', taskId: t.id })}
        className="text-slate-400 text-sm px-2" aria-label="הסרה">🗑️</button>
    </div>
  )

  return (
    <>
      <div className="grid grid-cols-3 gap-1 bg-slate-200/70 rounded-2xl p-1 mb-4 text-sm font-semibold">
        {([['kind', 'לפי סוג'], ['child', 'לפי ילד'], ['library', '📚 מאגר']] as const).map(([id, label]) => (
          <button key={id} onClick={() => setView(id)} className={`rounded-xl py-2 ${view === id ? 'bg-white shadow-sm' : 'text-slate-600'}`}>{label}</button>
        ))}
      </div>
      {view === 'library' && <Library kids={kids} onPick={(item) => {
        // Already in use → edit that task (e.g. add another child) instead of creating a duplicate.
        const existing = state.tasks.find((t) => t.active && sameTitle(t.title, item.title))
        if (existing) setEditing(existing)
        else openNew(fromLibrary(item, kids))
      }} />}
      {view === 'child' && <ByChild kids={kids} row={row} name={name} />}
      {view === 'kind' && (<>
      <div className="grid grid-cols-2 gap-2 mb-5">
        <button onClick={() => openNew()} className={btnPrimary}>+ משימה חדשה</button>
        <button onClick={addPack} className={btnGhost}>✨ משימות לפי גיל</button>
      </div>
      <p className="text-xs text-slate-400 -mt-3 mb-4 px-1">לוחצים על משימה כדי לערוך אותה. רעיונות מוכנים יש ב"📚 מאגר".</p>
      {groups.map(({ k, list }) => (
        <Section key={k} title={KIND_LABEL[k]}>
          <div className="grid gap-2">
            {list.map((t) => row(t))}
          </div>
        </Section>
      ))}
      </>)}
      {editing && <TaskForm task={editing === 'new' ? undefined : editing} template={editing === 'new' ? template : undefined}
        onClose={() => setEditing(null)} kids={kids} createdBy={member.id} />}
    </>
  )
}

/** Per child: everything that child does – routines, this week's rotations, one-offs. */
function ByChild({ kids, row, name }: { kids: Member[]; row: (t: Task, extra?: string) => React.ReactNode; name: (id: string) => string }) {
  const { state } = useStore()
  const active = state.tasks.filter((t) => t.active && t.kind !== 'homework')
  return (
    <>
      <p className="text-xs text-slate-400 mb-4 px-1">מה כל ילד עושה. לוחצים על משימה כדי לשנות למי היא שייכת.</p>
      {kids.map((k) => {
        const routines = active.filter((t) => t.kind === 'routine' && t.assignees.includes(k.id))
        const rotations = active.filter((t) => t.kind === 'rotation' && t.assignees.includes(k.id))
        const other = active.filter((t) => (t.kind === 'oneoff' || t.kind === 'bounty') && t.assignees.includes(k.id))
        return (
          <Section key={k.id} title={`${k.emoji} ${k.name}`}>
            <div className="grid gap-2">
              {!routines.length && !rotations.length && !other.length && <Empty>עוד אין משימות</Empty>}
              {routines.length > 0 && <div className="text-xs font-semibold text-slate-500 mt-1">שגרה</div>}
              {routines.map((t) => row(t, 'שגרה'))}
              {rotations.length > 0 && <div className="text-xs font-semibold text-slate-500 mt-1">תורנויות</div>}
              {rotations.map((t) => {
                const owner = rotationOwner(t)
                return row(t, owner === k.id ? '⭐ התור שלו/ה השבוע' : `השבוע: ${name(owner ?? '')}`)
              })}
              {other.length > 0 && <div className="text-xs font-semibold text-slate-500 mt-1">משימות נוספות</div>}
              {other.map((t) => row(t, KIND_LABEL[t.kind]))}
            </div>
          </Section>
        )
      })}
    </>
  )
}

const FOR_LABEL = { kid: 'לקטנים', teen: 'לגדולים', all: 'לכולם' } as const

/** Ready-made ideas. Items already in use are marked, so nothing gets added twice. */
function Library({ kids, onPick }: { kids: Member[]; onPick: (item: LibraryItem) => void }) {
  const { state } = useStore()
  const [cat, setCat] = useState<string>('הכול')
  const [age, setAge] = useState<'all' | 'kid' | 'teen'>('all')
  const used = (item: LibraryItem) => state.tasks.some((t) => t.active && sameTitle(t.title, item.title))
  const list = LIBRARY.filter((i) => (cat === 'הכול' || i.cat === cat) && (age === 'all' || i.for === 'all' || i.for === age))
  const cats = LIBRARY_CATS.filter((c) => list.some((i) => i.cat === c))
  const typeLabel = (i: LibraryItem) =>
    `${i.kind === 'routine' ? 'שגרה' : i.kind === 'rotation' ? 'תורנות' : 'פתוחה'} · ${
      i.recurrence === 'daily' ? daysLabel(i.days) || 'כל יום' : i.recurrence === 'weekly' ? 'שבועי' : 'מתי שצריך'}`
  const pts = (i: LibraryItem) => (i.for === 'teen' ? `+${i.points[0]}` : i.for === 'kid' ? `+${i.points[1]}` : i.points[0] === i.points[1] ? `+${i.points[0]}` : `+${i.points[0]}–${i.points[1]}`)
  void kids
  return (
    <>
      <p className="text-xs text-slate-500 mb-3 px-1">{LIBRARY.length} רעיונות מוכנים. בוחרים אחד, מחליטים למי, ושומרים. מה שכבר בשימוש מסומן ✓ (לחיצה עליו פותחת אותו לעריכה).</p>
      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2 -mx-1 px-1">
        {['הכול', ...LIBRARY_CATS].map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`shrink-0 rounded-full px-3 py-1 text-sm border ${cat === c ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>{c}</button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-1 mb-4 text-sm">
        {([['all', 'כל הגילים'], ['kid', 'לקטנים'], ['teen', 'לגדולים']] as const).map(([id, l]) => (
          <button key={id} onClick={() => setAge(id)} className={`rounded-xl py-1.5 border ${age === id ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>{l}</button>
        ))}
      </div>
      {cats.map((c) => (
        <Section key={c} title={c}>
          <div className="grid gap-2">
            {list.filter((i) => i.cat === c).map((i) => {
              const inUse = used(i)
              return (
                <button key={i.title} onClick={() => onPick(i)}
                  className={`rounded-2xl border p-3 flex items-center gap-3 text-right overflow-hidden ${inUse ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-slate-200'}`}>
                  <span className="text-2xl">{i.icon}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold">{i.title} <span className="text-sm font-normal text-slate-500">{pts(i)}</span></span>
                    <span className="block text-xs text-slate-500 truncate">{typeLabel(i)} · {FOR_LABEL[i.for]}</span>
                  </span>
                  <span className={`shrink-0 text-sm font-semibold ${inUse ? 'text-emerald-600' : 'text-indigo-600'}`}>{inUse ? '✓ בשימוש' : '+ להוסיף'}</span>
                </button>
              )
            })}
          </div>
        </Section>
      ))}
    </>
  )
}

const ICONS = ['🧹', '🍽️', '🗑️', '🧺', '🛏️', '🐶', '🌱', '🚗', '🛒', '📚', '🎒', '🧽', '🕯️', '⭐', '🍳', '🧸', '🚶', '🛍️']

/** Create a task, or edit an existing one (`task`). */
function TaskForm({ task: existing, template, onClose, kids, createdBy }: {
  task?: Task; template?: NewTaskTemplate; onClose: () => void; kids: Member[]; createdBy: string
}) {
  const { dispatch } = useStore()
  const task = existing ?? template
  const [f, setF] = useState({
    title: task?.title ?? '',
    icon: task?.icon ?? '🧹',
    points: task?.points ?? 10,
    kind: (task?.kind ?? 'oneoff') as TaskKind,
    recurrence: task?.recurrence ?? ('once' as Task['recurrence']),
    assignees: task?.assignees ?? kids.map((k) => k.id),
    needsApproval: task?.needsApproval ?? true,
    pointsFor: task?.pointsFor ?? ({} as Record<string, number>),
    days: task?.days ?? ([] as number[]),
  })
  const [perChild, setPerChild] = useState(!!task?.pointsFor && Object.keys(task.pointsFor).length > 0)
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }))
  const toggle = (id: string) => set('assignees', f.assignees.includes(id) ? f.assignees.filter((x) => x !== id) : [...f.assignees, id])
  const homework = f.kind === 'homework'

  const setKind = (kind: TaskKind) =>
    setF((p) => ({ ...p, kind, recurrence: kind === 'routine' || kind === 'rotation' ? (p.recurrence === 'once' ? 'daily' : p.recurrence) : 'once' }))

  // Per-child points only for children who can actually do it; equal-to-base values are dropped.
  const relevant = f.kind === 'bounty' && f.assignees.length === 0 ? kids.map((k) => k.id) : f.assignees
  const pointsFor = perChild
    ? Object.fromEntries(relevant.map((id) => [id, f.pointsFor[id] ?? f.points] as const).filter(([, v]) => v !== f.points))
    : undefined

  const save = () => {
    // [] / {} rather than undefined: undefined is dropped on the way to the server, so an edit could not clear them.
    const days = f.recurrence === 'daily' && f.days.length < 7 ? [...f.days].sort() : []
    const data = { ...f, title: f.title.trim(), days, pointsFor: pointsFor ?? {} }
    if (existing) dispatch({ type: 'updateTask', taskId: existing.id, patch: data })
    else dispatch({ type: 'addTask', task: { ...data, createdBy } })
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={existing ? 'עריכת משימה' : 'משימה חדשה'}>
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
      {!homework && (
        <Field label="סוג">
          <select className={inputCls} value={f.kind} onChange={(e) => setKind(e.target.value as TaskKind)}>
            <option value="oneoff">{KIND_LABEL.oneoff}</option>
            <option value="routine">{KIND_LABEL.routine} – לכל ילד שנבחר</option>
            <option value="rotation">{KIND_LABEL.rotation} – מתחלפת כל שבוע</option>
            <option value="bounty">{KIND_LABEL.bounty} – הראשון לוקח</option>
          </select>
        </Field>
      )}
      {(f.kind === 'routine' || f.kind === 'rotation') && (
        <Field group label="תדירות">
          <div className="grid grid-cols-2 gap-2">
            {(['daily', 'weekly'] as const).map((r) => (
              <button key={r} onClick={() => set('recurrence', r)} className={`rounded-xl py-2 border ${f.recurrence === r ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'}`}>
                {r === 'daily' ? 'כל יום' : 'פעם בשבוע'}
              </button>
            ))}
          </div>
          {f.recurrence === 'daily' && (
            <div className="mt-2">
              <div className="flex gap-1">
                {DAY_LETTERS.map((l, d) => {
                  const on = !f.days.length || f.days.includes(d)
                  const flip = () => {
                    const cur = f.days.length ? f.days : [0, 1, 2, 3, 4, 5, 6]
                    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]
                    set('days', next.length === 7 ? [] : next)
                  }
                  return <button key={d} onClick={flip} className={`flex-1 rounded-lg py-1.5 text-sm border ${on ? 'border-indigo-500 bg-indigo-50 font-semibold' : 'border-slate-200 text-slate-400'}`}>{l}</button>
                })}
              </div>
              <div className="text-xs text-slate-400 mt-1">{f.days.length ? `רק בימים: ${daysLabel(f.days)}` : 'כל ימות השבוע. לוחצים על יום כדי לבטל אותו (למשל: תיק רק בימי לימודים).'}</div>
            </div>
          )}
        </Field>
      )}
      {!homework && (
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
      )}
      <Field label={`נקודות: ${f.points}`}>
        <input type="range" min={5} max={100} step={5} value={f.points} onChange={(e) => set('points', Number(e.target.value))} className="w-full accent-indigo-600" />
      </Field>
      {!homework && relevant.length > 1 && (
        <div className="mb-4">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={perChild} onChange={(e) => setPerChild(e.target.checked)} className="w-5 h-5 accent-indigo-600" />
            <span>ניקוד שונה לכל ילד (לפי גיל)</span>
          </label>
          {perChild && (
            <div className="grid grid-cols-2 gap-2 mt-2">
              {relevant.map((id) => {
                const k = kids.find((x) => x.id === id)
                if (!k) return null
                return (
                  <label key={id} className="flex items-center gap-2 bg-slate-50 rounded-xl p-2">
                    <Avatar member={k} size="sm" />
                    <span className="flex-1 text-sm">{k.name}</span>
                    <input type="number" min={0} step={5} className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center"
                      value={f.pointsFor[id] ?? f.points}
                      onChange={(e) => set('pointsFor', { ...f.pointsFor, [id]: Math.max(0, Number(e.target.value) || 0) })} />
                  </label>
                )
              })}
            </div>
          )}
        </div>
      )}
      <label className="flex items-center gap-2 mb-5">
        <input type="checkbox" checked={f.needsApproval} onChange={(e) => set('needsApproval', e.target.checked)} className="w-5 h-5 accent-indigo-600" />
        <span>דורש אישור הורה</span>
      </label>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={!f.title.trim() || (f.kind !== 'bounty' && f.assignees.length === 0)} onClick={save}>שמירה</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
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
