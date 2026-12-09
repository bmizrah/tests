import { useState } from 'react'
import { Field, Sheet, btnGhost, btnPrimary, inputCls } from './ui'
import { IconPicker } from './IconPicker'
import { HE_DAY_LETTERS, addDays, children, dayKey } from '../lib/game'
import { useStore } from '../store'
import type { Member, Reminder } from '../types'

/** "היום" / "מחר" / "יום ג׳ 12/12" (+ time). */
export function whenLabel(r: Pick<Reminder, 'date' | 'time'>, today = dayKey()) {
  const d = r.date === today ? 'היום' : r.date === addDays(today, 1) ? 'מחר'
    : `יום ${HE_DAY_LETTERS[new Date(`${r.date}T12:00:00`).getDay()]} ${r.date.slice(8, 10)}/${r.date.slice(5, 7)}`
  return r.time ? `${d} ב-${r.time}` : d
}

const byDate = (a: Reminder, b: Reminder) => `${a.date}${a.time ?? '99'}`.localeCompare(`${b.date}${b.time ?? '99'}`)

/** 📌 The child's reminders – on top of the home screen until they tap "done" or the day passes. */
export function KidReminders({ member }: { member: Member }) {
  const { state, dispatch } = useStore()
  const today = dayKey()
  const list = (state.reminders ?? []).filter((r) => r.for.includes(member.id) && r.date >= today && !r.doneBy?.[member.id]).sort(byDate)
  if (!list.length) return null
  return (
    <div className="grid gap-2 mb-5">
      {list.map((r) => {
        const ticked = r.checked?.[member.id] ?? []
        return (
          <div key={r.id} className="rounded-2xl bg-yellow-50 border-2 border-yellow-300 p-3 text-yellow-950">
            <div className="flex items-start gap-2">
              <span className="text-2xl">{r.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="font-bold">{r.text}</div>
                <div className="text-xs text-yellow-800">📌 תזכורת · {whenLabel(r, today)}</div>
              </div>
            </div>
            {!!r.items?.length && (
              <div className="grid gap-1 mt-2">
                {r.items.map((i) => {
                  const on = ticked.includes(i)
                  return (
                    <button key={i} onClick={() => dispatch({ type: 'reminderCheck', id: r.id, memberId: member.id, item: i, on: !on })}
                      className={`flex items-center gap-2 rounded-xl px-3 py-2 text-right text-sm border ${on ? 'bg-yellow-100 border-yellow-200 line-through text-yellow-700' : 'bg-white border-yellow-200'}`}>
                      <span className="text-base">{on ? '✅' : '⬜'}</span>{i}
                    </button>
                  )
                })}
              </div>
            )}
            <button onClick={() => dispatch({ type: 'reminderDone', id: r.id, memberId: member.id, done: true })}
              className="w-full mt-2 rounded-xl bg-yellow-400 text-yellow-950 font-bold py-2 text-sm active:scale-[.98]">
              ✓ סיימתי{r.items?.length && ticked.length < r.items.length ? ` (${ticked.length}/${r.items.length})` : ''}
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** 📌 Parents: reminders for the children (no coins) – who already did it, remind again, edit. */
export function RemindersBoard({ member, kidId }: { member: Member; kidId?: string }) {
  const { state, dispatch } = useStore()
  const [editing, setEditing] = useState<Reminder | 'new' | null>(null)
  const [nudged, setNudged] = useState<Set<string>>(new Set())
  const today = dayKey()
  const name = (id: string) => state.members.find((m) => m.id === id)?.name ?? ''
  // Gone once every child is done or the day has passed.
  const list = (state.reminders ?? [])
    .filter((r) => r.date >= today && r.for.some((id) => !r.doneBy?.[id]) && (!kidId || r.for.includes(kidId)))
    .sort(byDate)
  const remind = (r: Reminder) => {
    for (const id of r.for.filter((k) => !r.doneBy?.[k])) dispatch({ type: 'nudge', memberId: id, text: `${r.icon} לא לשכוח: ${r.text} (${whenLabel(r, today)})`, by: member.id })
    setNudged(new Set([...nudged, r.id]))
  }
  return (
    <section className="mb-5">
      {list.length > 0 && (
        <div className="flex items-baseline justify-between mb-2 px-1">
          <h2 className="font-bold text-slate-800">📌 תזכורות <span className="text-sm font-normal text-slate-400">({list.length})</span></h2>
          <button onClick={() => setEditing('new')} className="text-sm text-indigo-600 font-semibold">+ תזכורת</button>
        </div>
      )}
      <div className="grid gap-2">
        {list.map((r) => (
          <div key={r.id} className="rounded-2xl border border-yellow-300 bg-yellow-50 p-3">
            <div className="flex items-start gap-2">
              <button onClick={() => setEditing(r)} className="flex-1 min-w-0 flex items-start gap-2 text-right">
                <span className="text-2xl">{r.icon}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold">{r.text}</span>
                  <span className="block text-xs text-slate-500">{whenLabel(r, today)}{r.items?.length ? ` · 🎒 ${r.items.length} פריטים` : ''}</span>
                </span>
              </button>
              <button onClick={() => remind(r)} disabled={nudged.has(r.id)} className="w-10 h-10 rounded-xl bg-indigo-50 text-lg disabled:opacity-40 shrink-0" aria-label="לתזכר שוב" title="לתזכר שוב">🔔</button>
              <button onClick={() => { if (confirm(`למחוק את התזכורת "${r.text}"?`)) dispatch({ type: 'removeReminder', id: r.id }) }} className="w-10 h-10 rounded-xl bg-rose-50 text-lg shrink-0" aria-label="מחיקה" title="מחיקה">🗑️</button>
            </div>
            <div className="flex flex-wrap gap-1 mt-2">
              {r.for.map((id) => {
                const done = !!r.doneBy?.[id]
                const n = r.checked?.[id]?.length ?? 0
                return (
                  <span key={id} className={`rounded-full px-2 py-0.5 text-xs border ${done ? 'bg-emerald-100 border-emerald-200 text-emerald-800' : 'bg-white border-slate-200 text-slate-600'}`}>
                    {done ? '✓ ' : ''}{name(id)}{!done && r.items?.length ? ` · ${n}/${r.items.length}` : !done ? ' · עוד לא' : ''}
                  </span>
                )
              })}
            </div>
          </div>
        ))}
        {!list.length && (
          <button onClick={() => setEditing('new')} className="rounded-2xl border-2 border-dashed border-yellow-300 bg-yellow-50/50 p-3 text-sm text-yellow-900 font-semibold">
            📌 תזכורת לילדים <span className="font-normal text-yellow-800">– בלי מטבעות, רק לא לשכוח (תיק לטיול, בגדי ספורט…)</span>
          </button>
        )}
      </div>
      {editing && <ReminderForm key={editing === 'new' ? 'new' : editing.id} reminder={editing === 'new' ? undefined : editing} kidId={kidId} by={member.id} onClose={() => setEditing(null)} />}
    </section>
  )
}

const ICONS = ['📌', '🎒', '🚌', '🏕️', '👟', '📚', '🥪', '💧', '🧢', '✏️', '🎂', '⚽', '🩺', '📝', '🎁', '⏰']

function ReminderForm({ reminder, kidId, by, onClose }: { reminder?: Reminder; kidId?: string; by: string; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const kids = children(state)
  const today = dayKey()
  const [text, setText] = useState(reminder?.text ?? '')
  const [icon, setIcon] = useState(reminder?.icon ?? '📌')
  const [who, setWho] = useState<string[]>(reminder?.for ?? (kidId ? [kidId] : []))
  const [date, setDate] = useState(reminder?.date ?? addDays(today, 1))
  const [time, setTime] = useState(reminder?.time ?? '')
  const [items, setItems] = useState((reminder?.items ?? []).join('\n'))
  const toggle = (id: string) => setWho(who.includes(id) ? who.filter((x) => x !== id) : [...who, id])
  const chip = (on: boolean) => `rounded-xl py-2 px-3 text-sm border ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200'}`
  const save = () => {
    dispatch({ type: 'saveReminder', by, reminder: { id: reminder?.id, text, icon, for: who, date, time: time || undefined, items: items.split('\n') } })
    onClose()
  }
  return (
    <Sheet open onClose={onClose} title={reminder ? '📌 עריכת תזכורת' : '📌 תזכורת חדשה'}>
      <Field label="מה לא לשכוח?">
        <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} maxLength={100} placeholder="למשל: להכין תיק לטיול" />
      </Field>
      <Field group label="למי?">
        <div className="flex flex-wrap gap-1">
          <button onClick={() => setWho(who.length === kids.length ? [] : kids.map((k) => k.id))} className={chip(who.length === kids.length)}>כולם</button>
          {kids.map((k) => <button key={k.id} onClick={() => toggle(k.id)} className={chip(who.includes(k.id))}>{k.name}</button>)}
        </div>
      </Field>
      <Field group label="לאיזה יום?">
        <div className="flex flex-wrap gap-1 items-center">
          <button onClick={() => setDate(today)} className={chip(date === today)}>היום</button>
          <button onClick={() => setDate(addDays(today, 1))} className={chip(date === addDays(today, 1))}>מחר</button>
          <input type="date" className={`${inputCls} flex-1 min-w-36`} value={date} min={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>
      </Field>
      <Field label="שעה (לא חובה) – אז תגיע התראה לטלפון">
        <div className="flex gap-2">
          <input type="time" className={`${inputCls} flex-1`} value={time} onChange={(e) => setTime(e.target.value)} />
          {time && <button onClick={() => setTime('')} className={btnGhost}>בלי שעה</button>}
        </div>
      </Field>
      {!time && <p className="text-xs text-slate-500 -mt-2 mb-3 px-1">בלי שעה: התראה בערב שלפני (18:30) ובבוקר של היום (07:00).</p>}
      <Field label="רשימה לסמן (לא חובה) – כל דבר בשורה נפרדת">
        <textarea className={`${inputCls} min-h-24`} value={items} onChange={(e) => setItems(e.target.value)} placeholder={'כובע\nבקבוק מים\nכריך'} />
      </Field>
      <Field group label="אייקון">
        <IconPicker groups={[{ name: '', icons: ICONS }]} value={icon} onChange={setIcon} />
      </Field>
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={!text.trim() || !who.length} onClick={save}>{reminder ? 'לשמור' : 'לשלוח לילדים'}</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
    </Sheet>
  )
}
