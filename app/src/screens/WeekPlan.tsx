import { useMemo, useState } from 'react'
import { Avatar } from '../components/ui'
import { HE_DAY_LETTERS, addDays, children, currentCompletion, dayKey, onDay, parseDay, rotatesDaily, rotationOwners, taskPoints, weekStart } from '../lib/game'
import { clockDate } from '../lib/clock'
import { useStore } from '../store'
import type { AppState, Member, Task } from '../types'

/**
 * 📆 The family's week at a glance (parents): who does what on each day, how the turns move between the children,
 * and whether the load is balanced. This week or next week (to see how the rotation changes).
 */

interface Item { task: Task; pts: number }
interface KidWeek {
  kid: Member
  /** per weekday (0 = Sunday): the tasks of that day */
  days: Item[][]
  /** once a week / one-off, any day of the week */
  anyDay: Item[]
  count: number
  coins: number
}

/** A clearly different color per child in this view (by order), so two children with similar icons never look alike. */
const KID_COLORS = ['bg-sky-500', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-600', 'bg-violet-600', 'bg-slate-700']

const HE_DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']

/** Everything each child has in the week that starts on `start` (routines, turns, one-offs – not open tasks or homework). */
export function weekPlan(state: AppState, start: string): { dates: Date[]; owners: Map<string, string>[]; kids: KidWeek[] } {
  const dates = Array.from({ length: 7 }, (_, i) => parseDay(addDays(start, i)))
  const owners = dates.map((d) => rotationOwners(state, d))
  const tasks = state.tasks.filter((t) => t.active && !t.hidden && (t.kind === 'routine' || t.kind === 'rotation' || t.kind === 'oneoff'))
  const kids = children(state).map((kid) => {
    const days: Item[][] = dates.map(() => [])
    const anyDay: Item[] = []
    for (const t of tasks) {
      const item = { task: t, pts: taskPoints(t, kid.id) }
      const mine = (i: number) => (t.kind === 'rotation' ? owners[i].get(t.id) === kid.id : t.assignees.includes(kid.id))
      if (t.kind === 'oneoff') {
        if (t.assignees.includes(kid.id) && currentCompletion(state, t, kid.id, dates[0])?.status !== 'approved') anyDay.push(item)
      } else if (t.recurrence === 'daily') {
        dates.forEach((d, i) => { if (onDay(t, d) && mine(i)) days[i].push(item) })
      } else if (t.days?.length && t.days.length < 7) {
        // once a week on a set day (e.g. Friday) → shown on that day
        const i = dates.findIndex((d) => onDay(t, d))
        if (i >= 0 && mine(i)) days[i].push(item)
      } else if (mine(0)) anyDay.push(item)
    }
    const all = [...days.flat(), ...anyDay]
    return { kid, days, anyDay, count: all.length, coins: all.reduce((s, x) => s + x.pts, 0) }
  })
  return { dates, owners, kids }
}

function Chip({ item, onEdit }: { item: Item; onEdit: (t: Task) => void }) {
  const turn = item.task.kind === 'rotation'
  return (
    <button onClick={() => onEdit(item.task)}
      className={`max-w-full inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs border text-right ${turn ? 'bg-violet-50 border-violet-200 text-violet-900' : item.task.kind === 'oneoff' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-sky-50 border-sky-200 text-sky-900'}`}>
      <span>{item.task.icon}</span>
      <span className="min-w-0 break-words">{item.task.title}</span>
      {turn && <span title="תורנות">🔄</span>}
      <span className="shrink-0 font-bold text-amber-700">+{item.pts}</span>
    </button>
  )
}

export function WeekPlan({ onEdit }: { onEdit: (t: Task) => void }) {
  const { state } = useStore()
  const [next, setNext] = useState(false)
  const today = clockDate()
  const start = next ? addDays(weekStart(today), 7) : weekStart(today)
  const plan = useMemo(() => weekPlan(state, start), [state, start])
  const [day, setDay] = useState<number>(today.getDay())
  const todayKey = dayKey(today)
  const range = `${plan.dates[0].getDate()}/${plan.dates[0].getMonth() + 1}–${plan.dates[6].getDate()}/${plan.dates[6].getMonth() + 1}`

  const maxCount = Math.max(1, ...plan.kids.map((k) => k.count))
  const counts = plan.kids.map((k) => k.count)
  const lo = plan.kids[counts.indexOf(Math.min(...counts))], hi = plan.kids[counts.indexOf(Math.max(...counts))]
  const balanced = !plan.kids.length || Math.min(...counts) >= Math.max(...counts) * 0.75
  const maxDay = Math.max(1, ...plan.kids.flatMap((k) => k.days.map((d) => d.length)))

  // Turns: daily-rotating ones change every day; the others go to one child for the whole week.
  const turns = state.tasks.filter((t) => t.active && !t.hidden && t.kind === 'rotation' && t.assignees.length)
  const kidById = new Map(plan.kids.map((k) => [k.kid.id, k.kid]))
  const colorOf = new Map(plan.kids.map((k, i) => [k.kid.id, KID_COLORS[i % KID_COLORS.length]]))

  return (
    <div className="mb-6">
      {/* which week */}
      <div className="flex items-center gap-2 mb-4">
        <div className="grid grid-cols-2 gap-1 bg-white border border-slate-200 rounded-2xl p-1 flex-1">
          {[false, true].map((n) => (
            <button key={String(n)} onClick={() => setNext(n)} className={`rounded-xl py-1.5 text-sm font-semibold ${next === n ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>{n ? 'שבוע הבא' : 'השבוע'}</button>
          ))}
        </div>
        <span dir="ltr" className="text-xs text-slate-500 shrink-0">{range}</span>
      </div>

      {/* balance */}
      <section className="rounded-2xl bg-white border border-slate-200 p-3 mb-4">
        <div className="flex items-baseline justify-between mb-2">
          <h3 className="font-bold text-slate-800">⚖️ כמה יש לכל ילד {next ? 'בשבוע הבא' : 'השבוע'}</h3>
        </div>
        <div className="grid gap-2">
          {plan.kids.map((k) => (
            <div key={k.kid.id} className="flex items-center gap-2">
              <Avatar member={k.kid} size="sm" />
              <span className="w-11 text-sm font-semibold truncate">{k.kid.name}</span>
              <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-indigo-500" style={{ width: `${(k.count / maxCount) * 100}%` }} /></div>
              <span className="text-xs text-slate-600 text-left shrink-0 whitespace-nowrap"><b className="text-slate-800">{k.count}</b> משימות · 🪙{k.coins}</span>
            </div>
          ))}
        </div>
        {plan.kids.length > 1 && (
          <div className={`mt-3 text-xs rounded-xl px-3 py-2 ${balanced ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'}`}>
            {balanced ? '✅ החלוקה מאוזנת' : `⚠️ ל${hi.kid.name} יש ${hi.count} משימות, ול${lo.kid.name} רק ${lo.count}. אפשר להעביר משימה בלחיצה עליה.`}
            <span className="block text-[11px] opacity-75 mt-0.5">סופרים כל פעם שמשימה מופיעה (שגרה יומית = 7 בשבוע). הצעירים מקבלים יותר מטבעות על אותה עבודה.</span>
          </div>
        )}
      </section>

      {/* kids × days */}
      <section className="rounded-2xl bg-white border border-slate-200 p-3 mb-4">
        <h3 className="font-bold text-slate-800 mb-1">📅 כמה משימות בכל יום</h3>
        <p className="text-[11px] text-slate-500 mb-2">לחיצה על יום מראה מה כל ילד עושה בו.</p>
        <div className="grid gap-1 items-center" style={{ gridTemplateColumns: `3.2rem repeat(7, minmax(0, 1fr)) 2.4rem` }}>
          <span />
          {plan.dates.map((d, i) => (
            <button key={i} onClick={() => setDay(i)} className={`text-center text-xs font-bold rounded-md py-0.5 ${day === i ? 'bg-slate-900 text-white' : dayKey(d) === todayKey ? 'text-indigo-700' : 'text-slate-500'}`}>{HE_DAY_LETTERS[i]}</button>
          ))}
          <span className="text-center text-[10px] text-slate-500 leading-tight">כל השבוע</span>
          {plan.kids.map((k) => [
            <span key={k.kid.id} className="text-xs font-semibold truncate">{k.kid.emoji} {k.kid.name}</span>,
            ...k.days.map((list, i) => (
              <button key={k.kid.id + i} onClick={() => setDay(i)}
                className={`h-8 rounded-md text-xs font-bold ${day === i ? 'ring-2 ring-slate-900' : ''} ${list.length ? 'text-indigo-950' : 'text-slate-300'}`}
                style={{ background: list.length ? `rgba(99,102,241,${0.12 + (list.length / maxDay) * 0.55})` : '#f8fafc' }}>{list.length || '–'}</button>
            )),
            <span key={k.kid.id + 'w'} className={`h-8 rounded-md text-xs font-bold flex items-center justify-center ${k.anyDay.length ? 'bg-amber-100 text-amber-900' : 'bg-slate-50 text-slate-300'}`}>{k.anyDay.length || '–'}</span>,
          ])}
        </div>
      </section>

      {/* one day */}
      <section className="mb-4">
        <h3 className="font-bold text-slate-800 px-1 mb-2">יום {HE_DAY_NAMES[day]} {plan.dates[day].getDate()}/{plan.dates[day].getMonth() + 1}{dayKey(plan.dates[day]) === todayKey ? ' (היום)' : ''}</h3>
        <div className="grid grid-cols-1 gap-2">
          {plan.kids.map((k) => (
            <div key={k.kid.id} className="min-w-0 rounded-2xl bg-white border border-slate-200 p-3">
              <div className="flex items-center gap-2 mb-2">
                <Avatar member={k.kid} size="sm" />
                <span className="font-bold flex-1">{k.kid.name}</span>
                <span className="text-xs text-slate-500">{k.days[day].length} משימות</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {k.days[day].length ? k.days[day].map((it) => <Chip key={it.task.id} item={it} onEdit={onEdit} />) : <span className="text-xs text-slate-400">אין משימות ביום הזה</span>}
              </div>
              {k.anyDay.length > 0 && (
                <div className="mt-2 pt-2 border-t border-dashed border-slate-200">
                  <div className="text-[11px] text-slate-500 mb-1">ובמהלך השבוע (מתי שנוח):</div>
                  <div className="flex flex-wrap gap-1.5">{k.anyDay.map((it) => <Chip key={it.task.id} item={it} onEdit={onEdit} />)}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* how the turns move */}
      {turns.length > 0 && (
        <section className="rounded-2xl bg-white border border-slate-200 p-3">
          <h3 className="font-bold text-slate-800 mb-1">🔄 התורנויות – של מי בכל יום</h3>
          <p className="text-[11px] text-slate-500 mb-2">לכל ילד צבע משלו. ☀️ מתחלפת כל יום · 📅 אותו ילד כל השבוע. כדאי לבדוק גם את "שבוע הבא" כדי לראות איך זה מתחלף.</p>
          <div className="grid gap-1 items-center" style={{ gridTemplateColumns: `repeat(7, minmax(0, 1fr))` }}>
            {HE_DAY_LETTERS.map((l, i) => <span key={i} className={`text-center text-[11px] font-bold ${dayKey(plan.dates[i]) === todayKey ? 'text-indigo-700' : 'text-slate-500'}`}>{l}</span>)}
            {turns.map((t) => {
              const daily = rotatesDaily(t)
              const cells = plan.dates.map((d, i) => {
                const shows = t.recurrence === 'daily' ? onDay(t, d) : !t.days?.length || onDay(t, d)
                return shows ? kidById.get(plan.owners[i].get(t.id) ?? '') : undefined
              })
              const weekOwner = !daily ? kidById.get(plan.owners[0].get(t.id) ?? '') : undefined
              return [
                <button key={t.id} onClick={() => onEdit(t)} className="min-w-0 text-right text-xs font-semibold text-slate-700 flex items-center gap-1 pt-2" style={{ gridColumn: 'span 7' }}>
                  <span>{t.icon}</span><span className="min-w-0 break-words">{t.title}</span><span className="shrink-0 text-[11px] font-normal text-slate-400">{daily ? '☀️ מתחלפת כל יום' : '📅 אותו ילד כל השבוע'}</span>
                </button>,
                ...(!daily && t.recurrence === 'weekly' && !t.days?.length
                  ? [<span key={t.id + 'w'} className={`h-7 rounded-md text-xs font-semibold flex items-center justify-center gap-1 ${weekOwner ? `${colorOf.get(weekOwner.id)} text-white` : 'bg-slate-50 text-slate-400'}`} style={{ gridColumn: 'span 7' }}>
                      {weekOwner ? <>{weekOwner.name} – פעם אחת במהלך השבוע</> : '–'}
                    </span>]
                  : cells.map((m, i) => (
                      <span key={t.id + i} title={m?.name} className={`h-7 min-w-0 rounded-md flex items-center justify-center text-[11px] font-bold overflow-hidden ${m ? `${colorOf.get(m.id)} text-white` : 'bg-slate-50 text-slate-300'}`}>{m ? m.name : '·'}</span>
                    ))),
              ]
            })}
          </div>
          <div className="flex flex-wrap gap-2 mt-2 text-[11px] text-slate-600">
            {plan.kids.map((k) => <span key={k.kid.id} className={`${colorOf.get(k.kid.id)} text-white font-bold rounded-md px-2 py-0.5`}>{k.kid.name}</span>)}
          </div>
        </section>
      )}
    </div>
  )
}
