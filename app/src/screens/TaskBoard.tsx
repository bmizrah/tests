import { useMemo, useState, type ReactNode } from 'react'
import { Avatar, Sheet, btnGhost } from '../components/ui'
import { RemindersBoard } from '../components/Reminders'
import { children, currentCompletion, daysLabel, homeworkFinished, rotationOwners, taskPoints, tasksFor, weekPotential, weekStart } from '../lib/game'
import { useStore } from '../store'
import type { AppState, Member, Task, TaskKind } from '../types'

/** Parents' task board: one child at a time ("what does Gal have?"), or the whole family as a grid where a tap moves a task between children. */

export const KIND_META: Record<TaskKind, { icon: string; label: string; hint: string; tone: string }> = {
  routine: { icon: '🔁', label: 'שגרה', hint: 'כל ילד שנבחר עושה בעצמו', tone: 'border-r-sky-400' },
  rotation: { icon: '🔄', label: 'תורנות', hint: 'כל שבוע ילד אחר מהסבב', tone: 'border-r-violet-400' },
  oneoff: { icon: '⭐', label: 'חד-פעמית', hint: 'פעם אחת ונגמר', tone: 'border-r-amber-400' },
  bounty: { icon: '🎯', label: 'פתוחה', hint: 'הראשון שלוקח – מקבל', tone: 'border-r-emerald-400' },
  homework: { icon: '📚', label: 'לימודים', hint: '', tone: 'border-r-rose-400' },
}

const freqLabel = (t: Task) => {
  if (t.kind === 'homework') return t.dueDate ? `עד ${t.dueDate.slice(8, 10)}/${t.dueDate.slice(5, 7)}` : ''
  if (t.kind === 'bounty') return t.assignees.length ? 'הראשון שלוקח' : 'פתוחה לכולם'
  if (t.recurrence === 'daily') return daysLabel(t) || 'כל יום'
  if (t.recurrence === 'weekly') return `פעם בשבוע${daysLabel(t) ? ` · ${daysLabel(t)}` : ''}`
  return 'פעם אחת'
}

/** Who can do it, after tapping a child – or a message why not. Bounty: [] = everyone. */
function nextAssignees(task: Task, kidId: string, kids: Member[]): string[] | string {
  const all = kids.map((k) => k.id)
  const cur = task.kind === 'bounty' && !task.assignees.length ? all : task.assignees
  const next = cur.includes(kidId) ? cur.filter((x) => x !== kidId) : [...cur, kidId]
  if (!next.length) return 'צריך לפחות ילד אחד. אפשר להסתיר 🙈 או למחוק את המשימה.'
  if (task.kind === 'bounty' && all.every((id) => next.includes(id))) return []
  return next
}

function useToggleKid() {
  const { state, dispatch } = useStore()
  const kids = children(state)
  return (task: Task, kidId: string) => {
    const next = nextAssignees(task, kidId, kids)
    if (typeof next === 'string') { alert(next); return }
    dispatch({ type: 'updateTask', taskId: task.id, patch: { assignees: next } })
  }
}

function kindPatch(task: Task, kind: TaskKind, kids: Member[]): Partial<Task> {
  const recurrence = kind === 'routine' || kind === 'rotation' ? (task.recurrence === 'once' ? 'daily' : task.recurrence) : 'once'
  let assignees = task.kind === 'bounty' && !task.assignees.length ? kids.map((k) => k.id) : task.assignees
  if (kind === 'bounty' && assignees.length === kids.length) assignees = []
  return { kind, recurrence, assignees }
}

/** Status of a task for one child right now. */
function statusOf(state: AppState, t: Task, kidId: string, owner?: string) {
  if (t.kind === 'rotation' && owner !== kidId) return null
  const c = t.kind === 'bounty' ? currentCompletion(state, t) : currentCompletion(state, t, kidId)
  if (!c) return null
  if (t.kind === 'bounty' && c.memberId !== kidId) return { text: `נלקחה ע״י ${state.members.find((m) => m.id === c.memberId)?.name ?? ''}`, cls: 'bg-slate-100 text-slate-500' }
  return c.status === 'approved' ? { text: t.recurrence === 'weekly' ? '✓ השבוע' : t.recurrence === 'daily' ? '✓ היום' : '✓ בוצע', cls: 'bg-emerald-100 text-emerald-800' }
    : { text: '⏳ לאישור', cls: 'bg-amber-100 text-amber-800' }
}

// ---------------- one child ----------------

export function KidBoard({ member, onEdit, onNew, onSwap }: { member: Member; onEdit: (t: Task) => void; onNew: (tpl: Partial<Task>) => void; onSwap: (t: Task) => void }) {
  const { state } = useStore()
  const kids = children(state)
  const [kidId, setKidId] = useState<string>(() => {
    const saved = localStorage.getItem('tasks-kid')
    return kids.some((k) => k.id === saved) ? saved! : kids[0]?.id ?? ''
  })
  const pick = (id: string) => { setKidId(id); try { localStorage.setItem('tasks-kid', id) } catch { /* ignore */ } }
  const [acting, setActing] = useState<Task | null>(null)
  const [showHidden, setShowHidden] = useState(false)
  const owners = useMemo(() => rotationOwners(state), [state])
  const today = useMemo(() => new Map(kids.map((k) => {
    const t = tasksFor(state, k)
    const list = [...t.routine, ...t.chores]
    return [k.id, { done: list.filter((i) => i.done?.status === 'approved' || i.done?.status === 'pending').length, all: list.length }]
  })), [state, kids])
  const kid = kids.find((k) => k.id === kidId)
  if (!kid) return null

  const mine = state.tasks.filter((t) => t.active && (t.kind === 'bounty' ? !t.assignees.length || t.assignees.includes(kid.id) : t.assignees.includes(kid.id)))
  const visible = mine.filter((t) => !t.hidden)
  const hidden = mine.filter((t) => t.hidden && t.kind !== 'homework')
  const routine = visible.filter((t) => t.kind === 'routine')
  const rotThis = visible.filter((t) => t.kind === 'rotation' && owners.get(t.id) === kid.id)
  const rotOther = visible.filter((t) => t.kind === 'rotation' && owners.get(t.id) !== kid.id)
  const oneoff = visible.filter((t) => t.kind === 'oneoff' && currentCompletion(state, t, kid.id)?.status !== 'approved')
  const bounty = visible.filter((t) => t.kind === 'bounty')
  const hw = mine.filter((t) => t.kind === 'homework' && !homeworkFinished(state, t))
  const pot = weekPotential(state, kid).total
  const td = today.get(kid.id)!
  const name = (id?: string) => state.members.find((m) => m.id === id)?.name ?? ''

  const row = (t: Task, opts: { faded?: boolean; note?: ReactNode } = {}) => {
    const st = statusOf(state, t, kid.id, owners.get(t.id))
    const pts = t.kind === 'homework' ? t.points : taskPoints(t, kid.id)
    return (
      <button key={t.id} onClick={() => setActing(t)}
        className={`w-full bg-white rounded-2xl border border-slate-200 border-r-4 ${KIND_META[t.kind].tone} p-3 flex items-center gap-3 text-right active:scale-[.99] ${opts.faded ? 'opacity-60' : ''}`}>
        <span className="text-2xl">{t.icon}</span>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold truncate">{t.title}</span>
          <span className="block text-xs text-slate-500 truncate">{opts.note ?? freqLabel(t)}{t.needsApproval ? ' · באישור' : ''}{t.needsPhoto ? ' 📸' : ''}</span>
        </span>
        {st && <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${st.cls}`}>{st.text}</span>}
        <span className="shrink-0 text-sm font-bold text-amber-700">+{pts}</span>
      </button>
    )
  }
  const group = (kind: TaskKind, list: Task[], extra?: ReactNode, title?: string) => (
    <section className="mb-5">
      <div className="flex items-baseline justify-between mb-2 px-1">
        <h3 className="font-bold text-slate-800">{KIND_META[kind].icon} {title ?? KIND_META[kind].label} <span className="text-sm font-normal text-slate-400">({list.length})</span></h3>
        <span className="text-xs text-slate-400">{KIND_META[kind].hint}</span>
      </div>
      <div className="grid gap-2">
        {list.map((t) => row(t))}
        {extra}
        {!list.length && !extra && <div className="text-sm text-slate-400 text-center py-3 rounded-2xl border border-dashed border-slate-200">אין</div>}
      </div>
    </section>
  )

  return (
    <>
      {/* children */}
      <div className="grid gap-2 mb-4" style={{ gridTemplateColumns: `repeat(${Math.min(kids.length, 4)}, minmax(0, 1fr))` }}>
        {kids.map((k) => {
          const d = today.get(k.id)!
          const on = k.id === kid.id
          return (
            <button key={k.id} onClick={() => pick(k.id)}
              className={`rounded-2xl p-2 flex flex-col items-center gap-1 border-2 transition ${on ? 'bg-indigo-50 border-indigo-500 shadow-sm' : 'bg-white border-slate-200'}`}>
              <Avatar member={k} size="sm" />
              <span className={`text-sm ${on ? 'font-bold' : 'font-medium'}`}>{k.name}</span>
              <span className="text-[11px] text-slate-500">היום {d.done}/{d.all}</span>
            </button>
          )
        })}
      </div>

      {/* summary */}
      <div className="rounded-2xl bg-gradient-to-l from-indigo-600 to-violet-600 text-white p-4 mb-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Avatar member={kid} />
          <div className="flex-1">
            <div className="font-bold text-lg">{kid.name}</div>
            <div className="text-sm opacity-90">היום: {td.done} מתוך {td.all} · השבוע עד 🪙 {pot}</div>
          </div>
          <button onClick={() => onNew({ assignees: [kid.id], kind: 'routine', recurrence: 'daily' })} className="rounded-xl bg-white/20 px-3 py-2 text-sm font-semibold">+ משימה</button>
        </div>
        <div className="flex flex-wrap gap-1.5 mt-3 text-xs">
          {([['routine', routine.length], ['rotation', rotThis.length], ['oneoff', oneoff.length], ['bounty', bounty.length], ['homework', hw.length]] as const).map(([k, n]) => (
            <span key={k} className="rounded-full bg-white/15 px-2 py-0.5">{KIND_META[k].icon} {KIND_META[k].label} {n}</span>
          ))}
        </div>
      </div>

      <RemindersBoard member={member} kidId={kid.id} />

      {group('routine', routine)}
      {group('rotation', rotThis, rotOther.length > 0 && (
        <>
          <div className="text-xs text-slate-500 px-1 mt-1">בסבב, אבל השבוע אצל מישהו אחר:</div>
          {rotOther.map((t) => row(t, { faded: true, note: <>השבוע אצל <b>{name(owners.get(t.id))}</b>{t.weekOwner?.[weekStart()] ? ' (הוחלף)' : ''}</> }))}
        </>
      ), 'תורנויות השבוע')}
      {group('oneoff', oneoff)}
      {group('bounty', bounty)}
      {hw.length > 0 && group('homework', hw)}

      {hidden.length > 0 && (
        <section className="mb-5">
          <button onClick={() => setShowHidden(!showHidden)} className="text-sm text-slate-500 px-1 mb-2">🙈 מוסתרות מ{kid.name} ({hidden.length}) {showHidden ? '▲' : '▼'}</button>
          {showHidden && <div className="grid gap-2">{hidden.map((t) => row(t, { faded: true }))}</div>}
        </section>
      )}
      <p className="text-xs text-slate-400 px-1 mb-4">לחיצה על משימה: להעביר לילד אחר, לשנות סוג, להחליף תורנות, להסתיר או לערוך.</p>
      {acting && <TaskActions task={state.tasks.find((t) => t.id === acting.id) ?? acting} onClose={() => setActing(null)} onEdit={onEdit} onSwap={onSwap} />}
    </>
  )
}

// ---------------- everyone (grid) ----------------

export function TaskGrid({ onEdit, onSwap }: { onEdit: (t: Task) => void; onSwap: (t: Task) => void }) {
  const { state } = useStore()
  const kids = children(state)
  const toggle = useToggleKid()
  const owners = useMemo(() => rotationOwners(state), [state])
  const [acting, setActing] = useState<Task | null>(null)
  const pots = useMemo(() => new Map(kids.map((k) => [k.id, weekPotential(state, k).total])), [state, kids])
  const cols = `minmax(0, 1fr) repeat(${kids.length}, 2.75rem)`
  const kinds: TaskKind[] = ['routine', 'rotation', 'oneoff', 'bounty']

  const cell = (t: Task, k: Member) => {
    const open = t.kind === 'bounty' && !t.assignees.length
    const idx = t.assignees.indexOf(k.id)
    const on = open || idx >= 0
    const owner = t.kind === 'rotation' && owners.get(t.id) === k.id
    const label = t.kind === 'rotation' && idx >= 0 ? (owner ? '★' : String(idx + 1)) : on ? '✓' : ''
    const cls = owner ? 'bg-violet-600 text-white border-violet-600'
      : on ? (open ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-indigo-100 text-indigo-800 border-indigo-300')
      : 'bg-white text-slate-300 border-slate-200 border-dashed'
    return (
      <button key={k.id} onClick={() => toggle(t, k.id)} aria-label={`${t.title} – ${k.name}`}
        className={`h-10 rounded-xl border text-sm font-bold active:scale-95 ${cls}`}>{label}</button>
    )
  }

  return (
    <>
      <div className="rounded-2xl bg-white border border-slate-200 p-3 mb-4 text-xs text-slate-600 leading-relaxed">
        לחיצה על משבצת מוסיפה או מורידה ילד מהמשימה. <b className="text-indigo-700">✓</b> = שלו/שלה ·
        בתורנות: <b>1, 2, 3</b> = הסדר בסבב, <b className="text-violet-700">★</b> = התור שלו/שלה השבוע ·
        <span className="text-emerald-700"> ✓ ירוק</span> = פתוחה לכולם. לחיצה על שם המשימה – עוד אפשרויות.
      </div>
      <div className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur py-2 grid gap-1.5 items-end" style={{ gridTemplateColumns: cols }}>
        <span />
        {kids.map((k) => (
          <span key={k.id} className="flex flex-col items-center text-[11px] font-semibold text-slate-700 truncate"><Avatar member={k} size="sm" />{k.name}</span>
        ))}
      </div>
      {kinds.map((kind) => {
        const list = state.tasks.filter((t) => t.active && t.kind === kind)
        if (!list.length) return null
        return (
          <section key={kind} className="mb-4">
            <h3 className="font-bold text-slate-800 px-1 my-2">{KIND_META[kind].icon} {KIND_META[kind].label} <span className="text-xs font-normal text-slate-400">· {KIND_META[kind].hint}</span></h3>
            <div className="grid gap-1.5">
              {list.map((t) => (
                <div key={t.id} className={`grid gap-1.5 items-center ${t.hidden ? 'opacity-50' : ''}`} style={{ gridTemplateColumns: cols }}>
                  <button onClick={() => setActing(t)} className={`min-w-0 h-10 bg-white rounded-xl border border-slate-200 border-r-4 ${KIND_META[t.kind].tone} px-2 flex items-center gap-1.5 text-right`}>
                    <span>{t.icon}</span>
                    <span className="truncate text-sm font-medium flex-1">{t.title}</span>
                    {t.hidden && <span className="text-xs">🙈</span>}
                  </button>
                  {kids.map((k) => cell(t, k))}
                </div>
              ))}
            </div>
          </section>
        )
      })}
      <div className="grid gap-1.5 items-center border-t border-slate-200 pt-2 mb-6" style={{ gridTemplateColumns: cols }}>
        <span className="text-xs text-slate-500 px-1">🪙 עד כמה השבוע (שגרה, תורנות, חד-פעמיות)</span>
        {kids.map((k) => <span key={k.id} className="text-center text-sm font-bold text-amber-700">{pots.get(k.id)}</span>)}
      </div>
      {acting && <TaskActions task={state.tasks.find((t) => t.id === acting.id) ?? acting} onClose={() => setActing(null)} onEdit={onEdit} onSwap={onSwap} />}
    </>
  )
}

// ---------------- quick actions for one task ----------------

function TaskActions({ task, onClose, onEdit, onSwap }: { task: Task; onClose: () => void; onEdit: (t: Task) => void; onSwap: (t: Task) => void }) {
  const { state, dispatch } = useStore()
  const kids = children(state)
  const toggle = useToggleKid()
  const [confirmDel, setConfirmDel] = useState(false)
  const owner = task.kind === 'rotation' ? rotationOwners(state).get(task.id) : undefined
  const open = task.kind === 'bounty' && !task.assignees.length
  const homework = task.kind === 'homework'
  const act = 'rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-medium active:scale-[.98] flex flex-col items-center gap-0.5'
  return (
    <Sheet open onClose={onClose} title={`${task.icon} ${task.title}`}>
      <div className="text-sm text-slate-500 -mt-2 mb-4">{KIND_META[task.kind].icon} {KIND_META[task.kind].label} · {freqLabel(task)}{task.hidden ? ' · 🙈 מוסתרת' : ''}</div>

      {!homework && (
        <div className="mb-5">
          <div className="text-sm font-semibold mb-2">{task.kind === 'rotation' ? '👥 מי בסבב (לפי הסדר)' : task.kind === 'bounty' ? '👥 למי פתוחה' : '👥 של מי'}</div>
          <div className="flex flex-wrap gap-2">
            {kids.map((k) => {
              const idx = task.assignees.indexOf(k.id)
              const on = open || idx >= 0
              return (
                <button key={k.id} onClick={() => toggle(task, k.id)}
                  className={`flex items-center gap-2 rounded-full pl-3 pr-1 py-1 border-2 ${on ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 opacity-60'}`}>
                  <Avatar member={k} size="sm" />
                  <span className="text-sm">{k.name}{task.kind === 'rotation' && idx >= 0 ? ` · ${idx + 1}` : ''}{owner === k.id ? ' ★' : ''}</span>
                </button>
              )
            })}
          </div>
          {open && <div className="text-xs text-emerald-700 mt-1.5">פתוחה לכל הילדים</div>}
          {task.kind === 'rotation' && owner && <div className="text-xs text-violet-700 mt-1.5">★ השבוע אצל {state.members.find((m) => m.id === owner)?.name}</div>}
        </div>
      )}

      {!homework && (
        <div className="mb-5">
          <div className="text-sm font-semibold mb-2">🔀 סוג המשימה</div>
          <div className="grid grid-cols-4 gap-1.5">
            {(['routine', 'rotation', 'oneoff', 'bounty'] as TaskKind[]).map((k) => (
              <button key={k} onClick={() => dispatch({ type: 'updateTask', taskId: task.id, patch: kindPatch(task, k, kids) })}
                className={`rounded-xl py-2 text-xs border-2 flex flex-col items-center ${task.kind === k ? 'border-indigo-500 bg-indigo-50 font-bold' : 'border-slate-200 bg-white'}`}>
                <span className="text-lg">{KIND_META[k].icon}</span>{KIND_META[k].label}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">{KIND_META[task.kind].hint}</div>
        </div>
      )}

      <div className="grid grid-cols-4 gap-1.5 mb-3">
        <button className={act} onClick={() => { onClose(); onEdit(task) }}><span className="text-lg">✏️</span>עריכה</button>
        {task.kind === 'rotation' && !task.hidden
          ? <button className={act} onClick={() => { onClose(); onSwap(task) }}><span className="text-lg">🔄</span>החלפה השבוע</button>
          : <span />}
        {!homework
          ? <button className={act} onClick={() => dispatch({ type: 'updateTask', taskId: task.id, patch: { hidden: !task.hidden } })}><span className="text-lg">{task.hidden ? '👁️' : '🙈'}</span>{task.hidden ? 'להציג' : 'להסתיר'}</button>
          : <span />}
        {confirmDel
          ? <button className={`${act} bg-rose-600 text-white border-rose-600`} onClick={() => { dispatch({ type: 'archiveTask', taskId: task.id }); onClose() }}><span className="text-lg">🗑️</span>בטוח?</button>
          : <button className={`${act} text-rose-700`} onClick={() => setConfirmDel(true)}><span className="text-lg">🗑️</span>מחיקה</button>}
      </div>
      <button className={`${btnGhost} w-full`} onClick={onClose}>סגירה</button>
    </Sheet>
  )
}
