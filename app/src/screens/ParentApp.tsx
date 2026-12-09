import { useMemo, useState } from 'react'
import { Avatar, BottomNav, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { RemindersBoard } from '../components/Reminders'
import { HE_DAY_LETTERS, children, daysLabel, homeworkFinished, overdueHomework, rotationOwner, weekPotential, weekStart } from '../lib/game'
import { useStore } from '../store'
import type { Member, Task, TaskKind } from '../types'
import { Announcements, Family, KudosInbox } from './Family'
import { agePack } from '../agePack'
import { Settings } from './Settings'
import { Shopping } from './Shopping'
import { ParentWallets } from './Wallet'
import { Approvals } from './Approvals'
import { IconPicker } from '../components/IconPicker'
import { Schedule } from './Schedule'
import { LIBRARY, LIBRARY_CATS, sameTitle, type LibraryItem } from '../taskLibrary'
import { RewardsManager } from './Rewards'

type TabId = 'approve' | 'tasks' | 'week' | 'wallets' | 'groceries' | 'family'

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
  const [tasksView, setTasksView] = useState<'tasks' | 'rewards'>('tasks')
  const pendingCount =
    state.completions.filter((c) => c.status === 'pending').length + state.purchases.filter((p) => p.status === 'requested').length + (state.moneyRequests ?? []).filter((r) => r.status === 'requested').length + state.shopping.items.filter((i) => i.pending).length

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
        {tab === 'approve' && (<><Announcements member={member} parent /><KudosInbox member={member} /><Approvals onManageRewards={() => { setTasksView('rewards'); setTab('tasks'); window.scrollTo(0, 0) }} /></>)}
        {tab === 'tasks' && (
          <>
            <div className="flex bg-slate-200/70 rounded-2xl p-1 mb-4">
              {([['tasks', '📋 משימות'], ['rewards', '🎁 פרסים']] as const).map(([id, label]) => (
                <button key={id} onClick={() => setTasksView(id)}
                  className={`flex-1 rounded-xl py-2 text-sm font-semibold ${tasksView === id ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}>{label}</button>
              ))}
            </div>
            {tasksView === 'tasks' ? <Tasks member={member} /> : <RewardsManager />}
          </>
        )}
        {tab === 'week' && <Schedule member={member} parent />}
        {tab === 'wallets' && <ParentWallets />}
        {tab === 'groceries' && <Shopping member={member} isParent />}
        {tab === 'family' && (<><Family member={member} parent /><GoalEditor /></>)}
      </main>
      <BottomNav active={tab} onChange={setTab} tabs={[
        { id: 'approve', label: 'אישורים', icon: '✔️', badge: pendingCount },
        { id: 'tasks', label: 'משימות ופרסים', icon: '📋' },
        { id: 'week', label: 'השבוע', icon: '📅' },
        { id: 'wallets', label: 'ארנקים', icon: '💰' },
        { id: 'groceries', label: 'קניות', icon: '🛒', badge: state.shopping.items.filter((i) => !i.pending).length },
        { id: 'family', label: 'משפחה', icon: '🏠' },
      ]} />
    </div>
  )
}

type NewTaskTemplate = Partial<Omit<Task, 'id' | 'active' | 'createdAt'>>

/** A library item → a prefilled new task: the right kids by age, age-adjusted points. */
function fromLibrary(item: LibraryItem, kids: Member[]): NewTaskTemplate {
  const fits = kids.filter((k) => item.for === 'all' || k.role === item.for)
  const [teenPts, kidPts] = item.points
  const base = item.for === 'kid' ? kidPts : teenPts
  const pointsFor = teenPts !== kidPts && base !== kidPts ? Object.fromEntries(fits.filter((k) => k.role === 'kid').map((k) => [k.id, kidPts])) : {}
  return {
    title: item.title, icon: item.icon, kind: item.kind, recurrence: item.recurrence, points: base,
    pointsFor: Object.keys(pointsFor).length ? pointsFor : undefined,
    assignees: item.kind === 'bounty' && item.for === 'all' ? [] : fits.map((k) => k.id),
    needsApproval: !!item.needsApproval, days: item.days,
  }
}

function Tasks({ member }: { member: Member }) {
  const { state, dispatch } = useStore()
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const [template, setTemplate] = useState<NewTaskTemplate | undefined>()
  const kids = children(state)
  const name = (id: string) => state.members.find((m) => m.id === id)?.name ?? ''
  const groups = (['routine', 'rotation', 'oneoff', 'bounty', 'homework'] as TaskKind[])
    .map((k) => ({ k, list: state.tasks.filter((t) => t.active && t.kind === k && !homeworkFinished(state, t)) }))
    .filter((g) => g.list.length)

  const who = (t: Task) => {
    if (t.kind === 'rotation') return `${t.hidden ? '' : `השבוע: ${name(rotationOwner(state, t) ?? '')}${t.weekOwner?.[weekStart()] ? ' (הוחלף)' : ''} · `}סבב: ${t.assignees.map(name).join(' ← ')}`
    if (t.kind === 'bounty') return t.assignees.length ? t.assignees.map(name).join(', ') : 'פתוח לכולם'
    return t.assignees.length === kids.length ? 'כל הילדים' : t.assignees.map(name).join(', ')
  }
  const pointsLabel = (t: Task) => {
    const values = [t.points, ...Object.values(t.pointsFor ?? {})]
    const lo = Math.min(...values), hi = Math.max(...values)
    return lo === hi ? `+${lo}` : `+${lo}–${hi}`
  }
  const active = state.tasks.filter((t) => t.active)
  const titles = new Set(active.map((t) => t.title))
  const addPack = () => {
    const teens = kids.filter((k) => k.role === 'teen').map((k) => k.id)
    const young = kids.filter((k) => k.role === 'kid').map((k) => k.id)
    // Never add a task that is already in the list (pressing twice used to duplicate everything).
    const fresh = agePack(teens, young, member.id).filter((t) => !titles.has(t.title))
    if (!fresh.length) { alert('כל המשימות לפי גיל כבר נמצאות ברשימה.'); return }
    if (!confirm(`להוסיף ${fresh.length} משימות מותאמות גיל? (אפשר להסתיר, לערוך או למחוק כל אחת אחר כך)`)) return
    dispatch({ type: 'addTasks', tasks: fresh })
  }

  // Same kind, title, frequency and children = a duplicate; the oldest copy is kept.
  const seen = new Set<string>()
  const duplicates = active.filter((t) => {
    const key = [t.kind, t.title, t.recurrence, [...t.assignees].sort().join(',')].join('|')
    if (seen.has(key)) return true
    seen.add(key)
    return false
  })
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const hiddenCount = active.filter((t) => t.hidden).length
  // Homework whose date passed and that wasn't marked done.
  const [view, setView] = useState<string>('all')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem('tasks-collapsed') ?? '[]')) } catch { return new Set() }
  })
  const toggleGroup = (k: string) => {
    const next = new Set(collapsed)
    if (next.has(k)) next.delete(k); else next.add(k)
    setCollapsed(next)
    try { localStorage.setItem('tasks-collapsed', JSON.stringify([...next])) } catch { /* ignore */ }
  }
  const [swapping, setSwapping] = useState<Task | null>(null)
  const [merging, setMerging] = useState<Task[] | null>(null)
  const [similarOk, setSimilarOk] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('tasks-similar-ok') ?? '[]') } catch { return [] }
  })
  // Near-duplicates: same kind, one title contains the other (e.g. "לנקות את המקלחת" / "…כולל אסלה").
  const similar = useMemo(() => {
    const list = active.filter((t) => t.kind !== 'homework')
    const groupOf = new Map<string, Task[]>()
    for (const t of list) {
      const norm = t.title.trim()
      const g = [...groupOf.values()].find((g) => g[0].kind === t.kind && g.some((x) => x.title.includes(norm) || norm.includes(x.title.trim())))
      if (g) g.push(t); else groupOf.set(t.id, [t])
    }
    return [...groupOf.values()].filter((g) => g.length > 1)
  }, [active])
  const groupKey = (g: Task[]) => g.map((t) => t.id).sort().join(',')
  const openSimilar = similar.filter((g) => !similarOk.includes(groupKey(g)))
  const potentials = useMemo(() => new Map(kids.map((k) => [k.id, weekPotential(state, k)])), [state, kids])

  const overdue = overdueHomework(state)
  const lateDays = new Map(overdue.map((o) => [o.task.id, o.days]))
  const [reminded, setReminded] = useState<Set<string>>(new Set())
  const remind = (taskIds: string[]) => {
    const byKid = new Map<string, string[]>()
    for (const o of overdue) if (taskIds.includes(o.task.id)) byKid.set(o.memberId, [...(byKid.get(o.memberId) ?? []), o.task.title])
    for (const [memberId, titles] of byKid) dispatch({ type: 'nudge', memberId, text: `עבר התאריך ועוד לא סימנת שסיימת: ${titles.join(', ')}`, by: '' })
    setReminded(new Set([...reminded, ...taskIds]))
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-2 mb-5">
        <button onClick={() => { setTemplate(undefined); setEditing('new') }} className={btnPrimary}>+ משימה חדשה</button>
        <button onClick={addPack} className={btnGhost}>✨ משימות לפי גיל</button>
      </div>
      {view !== 'library' && <RemindersBoard member={member} kidId={view === 'all' ? undefined : view} />}
      <div className="flex gap-2 overflow-x-auto mb-4 pb-1">
        <button onClick={() => setView('all')} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${view === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'}`}>כל המשימות</button>
        {kids.map((k) => (
          <button key={k.id} onClick={() => setView(k.id)} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${view === k.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200'}`}>
            {k.name} · 🪙 {potentials.get(k.id)?.total ?? 0}
          </button>
        ))}
        <button onClick={() => setView('library')} className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${view === 'library' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white border-slate-200'}`}>📚 מאגר רעיונות</button>
      </div>
      {view === 'all' && openSimilar.map((g) => (
        <div key={groupKey(g)} className="bg-amber-50 border border-amber-200 rounded-2xl p-3 mb-4 flex items-center gap-3">
          <span className="flex-1 text-sm text-amber-900">🧐 יש {g.length} משימות דומות: "{g[0].title}"{g.slice(1).map((t) => ` / "${t.title}"`).join('')}</span>
          <button className="rounded-xl bg-amber-500 text-white font-semibold px-3 py-2 text-sm shrink-0" onClick={() => setMerging(g)}>לבחור</button>
        </div>
      ))}
      {duplicates.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 mb-4 flex items-center gap-3">
          <span className="flex-1 text-sm text-amber-900">נמצאו {duplicates.length} משימות כפולות. הילדים רואים אותן כמה פעמים.</span>
          <button className="rounded-xl bg-amber-500 text-white font-semibold px-3 py-2 text-sm"
            onClick={() => duplicates.forEach((t) => dispatch({ type: 'archiveTask', taskId: t.id }))}>🧹 להסיר כפולות</button>
        </div>
      )}
      {view === 'library' && <Library onPick={(item) => {
        // Already in use → edit that task (e.g. add another child) instead of creating a duplicate.
        const existing = state.tasks.find((t) => t.active && sameTitle(t.title, item.title))
        if (existing) setEditing(existing)
        else { setTemplate(fromLibrary(item, kids)); setEditing('new') }
      }} />}
      {view !== 'all' && view !== 'library' && <KidWeek memberId={view} onEdit={setEditing} />}
      {view === 'all' && overdue.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 mb-4">
          <div className="text-sm text-rose-900 mb-2">⏰ {overdue.length === 1 ? 'משימת לימודים אחת שעבר לה התאריך ולא סומנה כגמורה.' : `${overdue.length} משימות לימודים שעבר להן התאריך ולא סומנו כגמורות.`}</div>
          <div className="flex gap-2">
            <button className="flex-1 rounded-xl bg-white border border-rose-200 text-rose-800 font-semibold px-3 py-2 text-sm disabled:opacity-60"
              disabled={overdue.every((o) => reminded.has(o.task.id))} onClick={() => remind(overdue.map((o) => o.task.id))}>
              {overdue.every((o) => reminded.has(o.task.id)) ? '✓ נשלחה תזכורת' : '🔔 לתזכר את הילדים'}
            </button>
            <button className="flex-1 rounded-xl bg-rose-600 text-white font-semibold px-3 py-2 text-sm"
              onClick={() => { if (confirm('למחוק את כל משימות הלימודים שעבר להן התאריך?')) overdue.forEach((o) => dispatch({ type: 'archiveTask', taskId: o.task.id })) }}>
              🗑️ {overdue.length === 1 ? 'למחוק אותה' : 'למחוק את כולן'}
            </button>
          </div>
        </div>
      )}
      {view === 'all' && <p className="text-xs text-slate-400 -mt-3 mb-4 px-1">
        לוחצים על משימה כדי לערוך אותה. 👁️ = הילדים רואים אותה, 🙈 = מוסתרת מהילדים (נשארת כאן ואפשר להחזיר).
        {hiddenCount > 0 && ` כרגע ${hiddenCount} מוסתרות.`}
      </p>}
      {view === 'all' && groups.map(({ k, list }) => (
        <section key={k} className="mb-6">
          <button onClick={() => toggleGroup(k)} className="w-full flex items-baseline justify-between mb-2 px-1 text-right">
            <h2 className="font-bold text-slate-800">{KIND_LABEL[k]} <span className="text-sm font-normal text-slate-400">({list.length})</span></h2>
            <span className="text-sm text-slate-400">{collapsed.has(k) ? '▼ לפתוח' : '▲'}</span>
          </button>
          {!collapsed.has(k) && <div className="grid gap-2">
            {list.map((t) => (
              <div key={t.id} className={`rounded-2xl border p-3 flex items-center gap-2 overflow-hidden ${t.hidden ? 'bg-slate-50 border-dashed border-slate-300' : lateDays.has(t.id) ? 'bg-rose-50 border-rose-300' : 'bg-white border-slate-200'}`}>
                <button onClick={() => setEditing(t)} className={`flex-1 min-w-0 overflow-hidden flex items-center gap-3 text-right ${t.hidden ? 'opacity-50' : ''}`}>
                  <span className="text-2xl">{t.icon}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold">{t.title} <span className="text-sm font-normal text-slate-500">{pointsLabel(t)}</span></span>
                    <span className="block text-xs text-slate-500 truncate">
                      {t.hidden ? 'מוסתרת מהילדים · ' : ''}{who(t)}{t.recurrence === 'daily' ? ' · יומי' : t.recurrence === 'weekly' ? ' · שבועי' : ''}{daysLabel(t) ? ` · ${daysLabel(t)}` : ''}{t.needsApproval ? ' · באישור' : ''}{t.dueDate && !lateDays.has(t.id) ? ` · עד ${t.dueDate.slice(8, 10)}/${t.dueDate.slice(5, 7)}` : ''}
                    </span>
                    {lateDays.has(t.id) && <span className="block text-xs text-rose-700 font-semibold">⏰ עבר התאריך ({t.dueDate!.slice(8, 10)}/{t.dueDate!.slice(5, 7)}) – לפני {lateDays.get(t.id) === 1 ? 'יום' : `${lateDays.get(t.id)} ימים`}</span>}
                  </span>
                </button>
                {confirmDel === t.id ? (
                  <div className="flex gap-1 shrink-0">
                    <button className="rounded-lg bg-rose-600 text-white text-sm px-2 py-1"
                      onClick={() => { dispatch({ type: 'archiveTask', taskId: t.id }); setConfirmDel(null) }}>למחוק</button>
                    <button className="rounded-lg bg-slate-100 text-sm px-2 py-1" onClick={() => setConfirmDel(null)}>ביטול</button>
                  </div>
                ) : (
                  <div className="flex gap-1 shrink-0">
                    {t.kind === 'rotation' && !t.hidden && (
                      <button onClick={() => setSwapping(t)} className="w-10 h-10 rounded-xl bg-sky-50 text-lg" aria-label="להחליף השבוע" title="להחליף השבוע">🔄</button>
                    )}
                    {lateDays.has(t.id) && (
                      <button onClick={() => remind([t.id])} disabled={reminded.has(t.id)}
                        className="w-10 h-10 rounded-xl bg-indigo-50 text-lg disabled:opacity-40" aria-label="לתזכר" title="לתזכר">🔔</button>
                    )}
                    {t.kind !== 'homework' && (
                      <button onClick={() => dispatch({ type: 'updateTask', taskId: t.id, patch: { hidden: !t.hidden } })}
                        className={`w-10 h-10 rounded-xl text-lg ${t.hidden ? 'bg-slate-200' : 'bg-emerald-50'}`}
                        aria-label={t.hidden ? 'להציג לילדים' : 'להסתיר מהילדים'} title={t.hidden ? 'להציג לילדים' : 'להסתיר מהילדים'}>
                        {t.hidden ? '🙈' : '👁️'}
                      </button>
                    )}
                    <button onClick={() => setConfirmDel(t.id)} className="w-10 h-10 rounded-xl bg-rose-50 text-lg" aria-label="מחיקה" title="מחיקה">🗑️</button>
                  </div>
                )}
              </div>
            ))}
          </div>}
        </section>
      ))}
      {swapping && <SwapSheet task={swapping} onClose={() => setSwapping(null)} />}
      {merging && <MergeSheet group={merging} who={who} onClose={() => setMerging(null)}
        onKeepAll={() => { const next = [...similarOk, groupKey(merging)]; setSimilarOk(next); try { localStorage.setItem('tasks-similar-ok', JSON.stringify(next)) } catch { /* ignore */ } setMerging(null) }} />}
      {editing && <TaskForm key={editing === 'new' ? `new-${template?.title ?? ''}` : editing.id} task={editing === 'new' ? undefined : editing} template={editing === 'new' ? template : undefined} onClose={() => setEditing(null)} kids={kids} createdBy={member.id} />}
    </>
  )
}

/** One child's week: what they have to do and what it's worth. */
const FOR_LABEL = { kid: 'לקטנים', teen: 'לגדולים', all: 'לכולם' } as const

/** 📚 Ready-made ideas. Items already in use are marked, so nothing gets added twice. */
function Library({ onPick }: { onPick: (item: LibraryItem) => void }) {
  const { state } = useStore()
  const [cat, setCat] = useState<string>('הכול')
  const [age, setAge] = useState<'all' | 'kid' | 'teen'>('all')
  const used = (item: LibraryItem) => state.tasks.some((t) => t.active && sameTitle(t.title, item.title))
  const list = LIBRARY.filter((i) => (cat === 'הכול' || i.cat === cat) && (age === 'all' || i.for === 'all' || i.for === age))
  const cats = LIBRARY_CATS.filter((c) => list.some((i) => i.cat === c))
  const dayNames = (days?: number[]) => (days?.length && days.length < 7 ? [...days].sort().map((x) => HE_DAY_LETTERS[x]).join(' ') : '')
  const typeLabel = (i: LibraryItem) =>
    `${i.kind === 'routine' ? 'שגרה' : i.kind === 'rotation' ? 'תורנות' : 'פתוחה'} · ${
      i.recurrence === 'daily' ? dayNames(i.days) || 'כל יום' : i.recurrence === 'weekly' ? 'שבועי' : 'מתי שצריך'}`
  const pts = (i: LibraryItem) => (i.for === 'teen' ? `+${i.points[0]}` : i.for === 'kid' ? `+${i.points[1]}` : i.points[0] === i.points[1] ? `+${i.points[0]}` : `+${i.points[0]}–${i.points[1]}`)
  return (
    <>
      <p className="text-xs text-slate-500 mb-3 px-1">{LIBRARY.length} רעיונות מוכנים. בוחרים אחד, מחליטים למי, ושומרים. מה שכבר בשימוש מסומן ✓ (לחיצה עליו פותחת אותו לעריכה).</p>
      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2">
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

function KidWeek({ memberId, onEdit }: { memberId: string; onEdit: (t: Task) => void }) {
  const { state } = useStore()
  const kid = state.members.find((m) => m.id === memberId)
  if (!kid) return null
  const { total, items } = weekPotential(state, kid)
  const open = state.tasks.filter((t) => t.active && !t.hidden && t.kind === 'bounty' && (t.assignees.length === 0 || t.assignees.includes(kid.id)))
  const hw = state.tasks.filter((t) => t.active && t.kind === 'homework' && t.assignees.includes(kid.id) && !homeworkFinished(state, t))
  const sections: [string, typeof items][] = [
    ['שגרה', items.filter((i) => i.task.kind === 'routine')],
    ['תורנויות השבוע', items.filter((i) => i.task.kind === 'rotation')],
    ['משימות חד-פעמיות', items.filter((i) => i.task.kind === 'oneoff')],
  ]
  const row = (t: Task, right: string, sub: string) => (
    <button key={t.id} onClick={() => onEdit(t)} className="w-full bg-white rounded-2xl border border-slate-200 p-3 flex items-center gap-3 text-right">
      <span className="text-2xl">{t.icon}</span>
      <span className="flex-1 min-w-0"><span className="block font-semibold">{t.title}</span><span className="block text-xs text-slate-500">{sub}</span></span>
      <span className="text-sm font-semibold text-amber-700 shrink-0">{right}</span>
    </button>
  )
  const freq = (t: Task, times: number) => (t.recurrence === 'daily' ? (daysLabel(t) ? `${daysLabel(t)} (${times} פעמים)` : 'כל יום') : t.recurrence === 'weekly' ? `פעם בשבוע${daysLabel(t) ? ` · ${daysLabel(t)}` : ''}` : 'פעם אחת')
  return (
    <>
      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 mb-5 text-amber-950">
        <div className="text-sm">השבוע {kid.name} יכול/ה להרוויח עד</div>
        <div className="text-2xl font-extrabold">🪙 {total} {state.settings.currencyName}</div>
        <div className="text-xs text-amber-800">ממשימות קבועות. משימה יומית נספרת לפי מספר הימים (למשל 15 × 7 = 105). משימות פתוחות ולימודים – בנוסף.</div>
      </div>
      {sections.map(([title, list]) => list.length > 0 && (
        <Section key={title} title={title} aside={`🪙 ${list.reduce((s, i) => s + i.perWeek, 0)}`}>
          <div className="grid gap-2">{list.map((i) => row(i.task, i.times > 1 ? `${i.perWeek / i.times} × ${i.times} = ${i.perWeek}` : `${i.perWeek}`, freq(i.task, i.times)))}</div>
        </Section>
      ))}
      {open.length > 0 && (
        <Section title="🎯 משימות פתוחות שאפשר לקחת">
          <div className="grid gap-2">{open.map((t) => row(t, `+${t.pointsFor?.[kid.id] ?? t.points}`, 'הראשון שלוקח – זוכה'))}</div>
        </Section>
      )}
      {hw.length > 0 && (
        <Section title="📚 לימודים">
          <div className="grid gap-2">{hw.map((t) => row(t, `+${t.points}`, t.dueDate ? `עד ${t.dueDate.slice(8, 10)}/${t.dueDate.slice(5, 7)}` : ''))}</div>
        </Section>
      )}
      {!items.length && !open.length && !hw.length && <Empty>אין משימות ל{kid.name} השבוע</Empty>}
    </>
  )
}

/** Swap a rotation chore to another child for this week only – the rotation itself stays. */
function SwapSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const ws = weekStart()
  const owner = rotationOwner(state, task)
  const kids = task.assignees.map((id) => state.members.find((m) => m.id === id)!).filter(Boolean)
  const save = (id: string | null) => {
    const kept = Object.fromEntries(Object.entries(task.weekOwner ?? {}).filter(([w]) => w > ws))
    dispatch({ type: 'updateTask', taskId: task.id, patch: { weekOwner: id ? { ...kept, [ws]: id } : kept } })
    onClose()
  }
  return (
    <Sheet open onClose={onClose} title={`🔄 ${task.title} – השבוע`}>
      <p className="text-sm text-slate-600 mb-3">מי עושה את זה השבוע? רק לשבוע הזה – משבוע הבא הסבב ממשיך כרגיל.</p>
      <div className="grid gap-2 mb-4">
        {kids.map((k) => (
          <button key={k.id} onClick={() => save(k.id)}
            className={`flex items-center gap-3 rounded-2xl border p-3 ${k.id === owner ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
            <Avatar member={k} size="sm" /><span className="flex-1 text-right font-semibold">{k.name}</span>
            {k.id === owner && <span className="text-xs text-indigo-700">עכשיו</span>}
          </button>
        ))}
      </div>
      {task.weekOwner?.[ws] && <button className={`${btnGhost} w-full`} onClick={() => save(null)}>לחזור לסבב הרגיל</button>}
    </Sheet>
  )
}

/** Similar tasks: keep one (the others are removed) or say they are different. */
function MergeSheet({ group, who, onClose, onKeepAll }: { group: Task[]; who: (t: Task) => string; onClose: () => void; onKeepAll: () => void }) {
  const { dispatch } = useStore()
  const keep = (t: Task) => {
    if (!confirm(`להשאיר רק את "${t.title}" ולמחוק את ${group.length - 1} האחרות?`)) return
    group.filter((x) => x.id !== t.id).forEach((x) => dispatch({ type: 'archiveTask', taskId: x.id }))
    onClose()
  }
  return (
    <Sheet open onClose={onClose} title="🧐 משימות דומות">
      <p className="text-sm text-slate-600 mb-3">איזו להשאיר? האחרות יימחקו.</p>
      <div className="grid gap-2 mb-4">
        {group.map((t) => (
          <div key={t.id} className="bg-white rounded-2xl border border-slate-200 p-3">
            <div className="font-semibold">{t.icon} {t.title}</div>
            <div className="text-xs text-slate-500 mb-2">{who(t)} · {t.recurrence === 'daily' ? 'יומי' : t.recurrence === 'weekly' ? 'שבועי' : 'פעם אחת'} · +{t.points}{t.needsApproval ? ' · באישור' : ''}</div>
            <button className="rounded-xl bg-indigo-600 text-white text-sm font-semibold px-3 py-1.5" onClick={() => keep(t)}>להשאיר רק את זאת</button>
          </div>
        ))}
      </div>
      <button className={`${btnGhost} w-full`} onClick={onKeepAll}>הן שונות – להשאיר את כולן</button>
    </Sheet>
  )
}

const ICON_GROUPS: { name: string; icons: string[] }[] = [
  { name: 'גוף והיגיינה', icons: ['🪥', '🚿', '🛁', '🧼', '💇', '💊', '😴', '🌅'] },
  { name: 'חדר ובגדים', icons: ['🛏️', '🧸', '👕', '🧦', '👟', '🧺', '📦', '🪟'] },
  { name: 'מטבח', icons: ['🍽️', '🍳', '🥪', '🥗', '🍎', '🥤', '🧃', '🫖'] },
  { name: 'ניקיון', icons: ['🧹', '🧽', '🗑️', '♻️', '🪣', '🧴', '🫧', '🧻'] },
  { name: 'חיות וגינה', icons: ['🐶', '🐱', '🐟', '🐦', '🌱', '🌻', '💧', '🍂'] },
  { name: 'לימודים וחוגים', icons: ['📚', '✏️', '🎒', '📖', '🧮', '🎹', '🎸', '⚽', '🏀', '🏊', '🚲', '🏃'] },
  { name: 'בית ומשפחה', icons: ['🛒', '🛍️', '🚗', '👶', '👵', '📞', '💌', '🕯️', '🙏', '🤝', '🚶', '⭐'] },
]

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
    needsPhoto: task?.needsPhoto ?? false,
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
    // [] / {} / false rather than undefined: undefined is dropped on the way to the server, so an edit could not clear them.
    const days = !homework && f.days.length && f.days.length < 7 ? [...f.days].sort() : []
    const data = { ...f, needsPhoto: f.needsApproval && f.needsPhoto, title: f.title.trim(), pointsFor: pointsFor && Object.keys(pointsFor).length ? pointsFor : {}, days }
    if (existing) dispatch({ type: 'updateTask', taskId: existing.id, patch: data })
    else dispatch({ type: 'addTask', task: { ...data, createdBy } })
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={existing ? 'עריכת משימה' : 'משימה חדשה'}>
      <Field label="מה המשימה?">
        <input className={inputCls} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="למשל: להאכיל את הכלב" />
      </Field>
      <Field group label="אייקון"><IconPicker groups={ICON_GROUPS} value={f.icon} onChange={(i) => set('icon', i)} /></Field>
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
        </Field>
      )}
      {!homework && (
        <Field group label={f.recurrence === 'weekly' ? 'באיזה יום זה מופיע? (בלי בחירה = כל השבוע)' : 'באילו ימים? (בלי בחירה = כל יום)'}>
          <div className="grid grid-cols-7 gap-1">
            {HE_DAY_LETTERS.map((l, i) => (
              <button key={l} onClick={() => set('days', f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i])}
                className={`rounded-xl py-2 border text-sm ${f.days.includes(i) ? 'border-indigo-500 bg-indigo-50 font-semibold' : 'border-slate-200'}`}>{l}</button>
            ))}
          </div>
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
      <Field label="מטבעות">
        <div className="flex items-center gap-3">
          <input type="range" min={5} max={100} step={5} value={Math.min(100, f.points)} onChange={(e) => set('points', Number(e.target.value))} className="flex-1 accent-indigo-600" />
          <input type="number" inputMode="numeric" min={1} max={500} value={f.points || ''}
            onChange={(e) => set('points', Math.min(500, Math.max(0, Math.round(Number(e.target.value) || 0))))}
            className="w-20 rounded-xl border border-slate-200 px-2 py-2 text-center font-semibold" aria-label="מספר מטבעות" />
        </div>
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
      {f.needsApproval && f.kind !== 'homework' && (
        <label className="flex items-start gap-2 mb-5 -mt-3 bg-indigo-50 rounded-xl p-2.5">
          <input type="checkbox" checked={f.needsPhoto} onChange={(e) => set('needsPhoto', e.target.checked)} className="w-5 h-5 accent-indigo-600 mt-0.5" />
          <span>
            📸 לבקש תמונה כשמסיימים
            <span className="block text-xs text-slate-500">הילד מצלם (למשל את החדר המסודר) והתמונה מגיעה אליכם לאישורים. נמחקת אחרי שבועיים. כדאי רק למשימות שבאמת צריך לראות.</span>
          </span>
        </label>
      )}
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={!f.title.trim() || f.points < 1 || (f.kind !== 'bounty' && f.assignees.length === 0)} onClick={save}>שמירה</button>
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
