import { dayKey, daysUntil, hebrewDay, homeworkPoints, needsOk, taskPoints, type TodayItem } from '../lib/game'

export type Skin = 'kid' | 'teen'

function dueLabel(due: string) {
  const d = daysUntil(due)
  if (d < 0) return { text: `באיחור של ${-d} ימים`, cls: 'text-rose-600' }
  if (d === 0) return { text: 'להיום', cls: 'text-amber-600' }
  if (d === 1) return { text: 'למחר', cls: 'text-amber-600' }
  return { text: `ל${hebrewDay(due)} (עוד ${d} ימים)`, cls: 'text-slate-500' }
}

export function TaskCard({ item, skin, onDo, onUndo, onEdit, onSwap, currency, memberId }: {
  item: TodayItem
  /** 🔄 ask a sibling to swap this rotation chore this week */
  onSwap?: () => void
  /** ✏️ the child fixes / deletes homework they added themselves */
  onEdit?: () => void
  memberId: string
  skin: Skin
  onDo: () => void
  onUndo?: () => void
  currency: string
}) {
  const { task, done } = item
  const pending = done?.status === 'pending'
  const approved = done?.status === 'approved'
  const pts = task.kind === 'homework' ? homeworkPoints(task) : taskPoints(task, memberId)
  const ok = needsOk(task, memberId)
  const canUndo = done && (pending || (!ok && dayKey(new Date(done.createdAt)) === dayKey()))
  const kid = skin === 'kid'

  return (
    <div
      className={`flex items-center gap-3 bg-white border transition ${kid ? 'rounded-3xl p-4 border-slate-100 shadow-sm' : 'rounded-2xl p-3 border-slate-200'} ${approved ? 'opacity-60' : ''}`}
    >
      <span className={`${kid ? 'text-4xl w-14 h-14' : 'text-2xl w-10 h-10'} rounded-2xl bg-slate-50 flex items-center justify-center shrink-0`}>
        {task.icon}
      </span>
      <div className="flex-1 min-w-0">
        <div className={`font-semibold ${kid ? 'text-lg' : ''} ${approved ? 'line-through' : ''}`}>{task.title}</div>
        <div className="text-sm text-slate-500 flex flex-wrap gap-x-2">
          <span>+{pts} {currency}</span>
          {ok && !done && <span>{task.needsPhoto ? '· 📸 מצלמים כשמסיימים' : '· צריך אישור הורה'}</span>}
          {pending && <span className="text-amber-600">· ממתין לאישור ⏳</span>}
          {task.dueDate && !approved && <span className={dueLabel(task.dueDate).cls}>· {dueLabel(task.dueDate).text}</span>}
        </div>
      </div>
      {onSwap && !done && (
        <button onClick={onSwap} className={`${kid ? 'w-11 h-11 text-xl' : 'w-9 h-9'} rounded-full bg-sky-50 shrink-0`} aria-label="להחליף" title="לבקש מאח/ות להחליף השבוע">🔄</button>
      )}
      {onEdit && !approved && (
        <button onClick={onEdit} className={`${kid ? 'w-11 h-11 text-xl' : 'w-9 h-9'} rounded-full bg-slate-50 shrink-0`} aria-label="לתקן" title="לתקן או למחוק">✏️</button>
      )}
      {done ? (
        <button
          onClick={canUndo ? onUndo : undefined}
          className={`${kid ? 'w-14 h-14 text-3xl' : 'w-10 h-10 text-xl'} rounded-full flex items-center justify-center shrink-0 animate-pop ${pending ? 'bg-amber-100' : 'bg-emerald-100'}`}
          aria-label={canUndo ? 'ביטול' : 'בוצע'}
          title={canUndo ? 'לחיצה מבטלת' : undefined}
        >
          {pending ? '⏳' : '✅'}
        </button>
      ) : (
        <button
          onClick={onDo}
          className={`${kid ? 'w-14 h-14 text-lg' : 'w-10 h-10'} rounded-full border-2 border-slate-300 shrink-0 active:scale-90 transition hover:border-emerald-400`}
          aria-label="סימון כבוצע"
        />
      )}
    </div>
  )
}
