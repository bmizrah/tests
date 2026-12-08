import { useCallback, useEffect, useState } from 'react'
import { Avatar, Empty, Field, Section, Sheet, btnGhost, btnPrimary, inputCls } from '../components/ui'
import { HE_DAY_LETTERS, addDays, dayKey, parseDay } from '../lib/game'
import {
  ACTIVITY_ICONS, AGENDA_ICONS, BRING_PRESETS, agendaOn, rideOptions, dayActivities, dayTitle,
  missingRides, rideLabel, shortDate, weekDays, whenLabel, type Occurrence,
} from '../lib/schedule'
import { api, useStore } from '../store'
import { IconPicker } from '../components/IconPicker'
import { datesOn } from '../lib/family'
import type { Activity, AgendaItem, Member } from '../types'

// ---------- 💑 the parents' own items (fetched only by a signed-in parent) ----------

function useAgenda(enabled: boolean) {
  const [items, setItems] = useState<AgendaItem[]>([])
  const load = useCallback(async () => {
    if (!enabled) return
    const r = await api<{ items?: AgendaItem[] }>('/api/agenda')
    if (r.ok && r.data.items) setItems(r.data.items)
  }, [enabled])
  useEffect(() => {
    void load()
    const onShow = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])
  const save = async (body: { item?: Partial<AgendaItem>; remove?: string }) => {
    const r = await api<{ items?: AgendaItem[]; error?: string }>('/api/agenda', { method: 'POST', json: body })
    if (r.ok && r.data.items) setItems(r.data.items)
    return r.ok ? null : r.data.error ?? 'לא נשמר'
  }
  return { items, save }
}

// ---------- the tab ----------

type Filter = 'all' | 'us' | string

export function Schedule({ member, parent }: { member: Member; parent: boolean }) {
  const { state, dispatch, parentId } = useStore()
  const today = dayKey()
  const [day, setDay] = useState(today)
  const [filter, setFilter] = useState<Filter>('all')
  // A child: only my things, or the whole family (never the parents' 💑 items – those never reach a child's phone).
  const [mine, setMine] = useState(true)
  const [editing, setEditing] = useState<Partial<Activity> | null>(null)
  const [editingUs, setEditingUs] = useState<Partial<AgendaItem> | null>(null)
  const [open, setOpen] = useState<Occurrence | null>(null)
  const agenda = useAgenda(parent && !!parentId) // only once the parent PIN session is confirmed
  const kids = state.members.filter((m) => m.role !== 'parent')
  const byId = (id: string) => state.members.find((m) => m.id === id)

  const forMember = parent ? (filter === 'all' || filter === 'us' ? undefined : filter) : member.id
  const visible = (o: Occurrence) => parent || !mine || o.activity.memberIds.includes(member.id)
  const occs = filter === 'us' ? [] : dayActivities(state, day, parent ? forMember : undefined).filter(visible)
  const ours = parent && (filter === 'all' || filter === 'us') ? agendaOn(agenda.items, day) : []
  const count = (d: string) => dayActivities(state, d, parent ? forMember : undefined).filter((o) => !o.cancelled && visible(o)).length + (parent && (filter === 'all' || filter === 'us') ? agendaOn(agenda.items, d).length : 0)
  const missing = parent ? missingRides(state, day) : []
  const weekly = (state.activities ?? []).filter((a) => !a.date && (!a.until || a.until >= today))

  return (
    <>
      {/* week strip */}
      <div className="flex items-center gap-1 mb-3">
        <button onClick={() => setDay(addDays(day, -7))} className="w-8 h-8 rounded-full bg-white border border-slate-200 shrink-0" aria-label="שבוע קודם">›</button>
        <div className="grid grid-cols-7 gap-1 flex-1">
          {weekDays(day).map((d) => {
            const n = count(d)
            const on = d === day
            return (
              <button key={d} onClick={() => setDay(d)}
                className={`rounded-xl py-1.5 flex flex-col items-center text-xs border ${on ? 'bg-indigo-600 text-white border-indigo-600' : d === today ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-200'}`}>
                <span className="font-semibold">{HE_DAY_LETTERS[parseDay(d).getDay()]}</span>
                <span className={on ? 'opacity-90' : 'text-slate-400'}>{shortDate(d)}</span>
                <span className="h-2 flex gap-0.5 mt-0.5">{Array.from({ length: Math.min(n, 3) }, (_, i) => <i key={i} className={`w-1 h-1 rounded-full ${on ? 'bg-white' : 'bg-indigo-400'}`} />)}</span>
              </button>
            )
          })}
        </div>
        <button onClick={() => setDay(addDays(day, 7))} className="w-8 h-8 rounded-full bg-white border border-slate-200 shrink-0" aria-label="שבוע הבא">‹</button>
      </div>

      {!parent && (
        <div className="grid grid-cols-2 gap-1 mb-3 bg-slate-200/60 rounded-full p-1">
          {[{ v: true, label: '🙋 שלי' }, { v: false, label: '👨‍👩‍👧‍👦 כל המשפחה' }].map((o) => (
            <button key={o.label} onClick={() => setMine(o.v)} className={`rounded-full py-1.5 text-sm font-semibold ${mine === o.v ? 'bg-white shadow-sm' : 'text-slate-500'}`}>{o.label}</button>
          ))}
        </div>
      )}
      {parent && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 mb-3 -mx-1 px-1">
          {[{ id: 'all', label: 'כולם' }, ...kids.map((k) => ({ id: k.id, label: k.name })), ...state.members.filter((m) => m.role === 'parent').map((p) => ({ id: p.id, label: p.name })), { id: 'us', label: '💑 שלנו' }].map((c) => (
            <button key={c.id} onClick={() => setFilter(c.id)}
              className={`rounded-full px-3 py-1.5 text-sm whitespace-nowrap border ${filter === c.id ? (c.id === 'us' ? 'bg-rose-500 text-white border-rose-500' : 'bg-slate-800 text-white border-slate-800') : 'bg-white border-slate-200'}`}>
              {c.label}
            </button>
          ))}
        </div>
      )}

      <Section title={dayTitle(day, today)} aside={day !== today ? <button onClick={() => setDay(today)} className="text-indigo-600 text-sm">להיום</button> : undefined}>
        {missing.length > 0 && filter !== 'us' && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 mb-2 text-sm">
            <div className="font-semibold text-rose-800 mb-1">🚗 עוד לא נקבע מי מסיע</div>
            {missing.map(({ occ, leg }) => (
              <RidePicker key={occ.activity.id + leg} occ={occ} leg={leg} compact />
            ))}
          </div>
        )}
        <div className="grid gap-2">
          {datesOn(state, day).map((d) => (
            <div key={d.id} className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-center gap-3">
              <span className="text-2xl">{d.icon}</span>
              <span className="font-semibold flex-1">{d.title}{d.age ? ` (${d.age})` : ''}</span>
            </div>
          ))}
          {occs.length === 0 && ours.length === 0 && !datesOn(state, day).length && <Empty>{parent ? 'אין כלום ביום הזה' : (mine ? 'אין לך כלום ביום הזה' : 'אין כלום ביום הזה')}</Empty>}
          {merge(occs, ours).map((x) =>
            'activity' in x ? (
              <ActivityCard key={x.activity.id} occ={x} me={parent ? undefined : member.id} onOpen={parent ? () => setOpen(x) : undefined} />
            ) : (
              <button key={x.id} onClick={() => setEditingUs(x)} className="text-right rounded-2xl bg-rose-50 border border-rose-200 p-3 flex gap-3 items-start">
                <span className="text-2xl">{x.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{x.title}</div>
                  <div className="text-sm text-rose-800/70">{whenLabel(x)}{x.days.length ? ' · כל שבוע' : ''} · רק לשניכם 💑</div>
                  {x.note && <div className="text-sm text-slate-600 mt-1">{x.note}</div>}
                </div>
              </button>
            ),
          )}
        </div>
      </Section>

      {parent && (
        <>
          <div className="grid grid-cols-2 gap-2 mb-6">
            <button className={btnPrimary} onClick={() => setEditing({ date: day, days: [], memberIds: filter !== 'all' && filter !== 'us' ? [filter] : [], icon: filter === member.id || state.members.find((m) => m.id === filter)?.role === 'parent' ? '🏋️' : '⚽', time: '17:00' })}>+ חוג / אירוע</button>
            <button className="rounded-2xl bg-rose-500 text-white font-semibold py-3" onClick={() => setEditingUs({ date: day, days: [], icon: '💑' })}>+ 💑 רק לנו</button>
          </div>
          {weekly.length > 0 && (
            <Section title="קבוע כל שבוע" aside={weekly.length}>
              <div className="grid gap-1.5">
                {weekly.sort((a, b) => a.days[0] - b.days[0] || a.time.localeCompare(b.time)).map((a) => (
                  <button key={a.id} onClick={() => setEditing(a)} className="text-right bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center gap-2 text-sm">
                    <span className="text-lg">{a.icon}</span>
                    <span className="font-semibold">{a.title}</span>
                    <span className="text-slate-500 flex-1 truncate">· {a.memberIds.map((id) => byId(id)?.name).join(', ')}</span>
                    <span className="text-slate-500 whitespace-nowrap">{a.days.map((d) => HE_DAY_LETTERS[d]).join(' ')} {a.time}</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-2 px-1">💑 מה שתרשמו "רק לנו" נשמר בנפרד – הילדים לא מקבלים אותו בכלל, גם לא בטלפון שלהם.</p>
            </Section>
          )}
        </>
      )}

      {open && (
        <OccurrenceSheet occ={dayActivities(state, open.date).find((o) => o.activity.id === open.activity.id) ?? open}
          onClose={() => setOpen(null)} onEdit={() => { setEditing(open.activity); setOpen(null) }}
          onSkip={(skip) => dispatch({ type: 'skipActivity', id: open.activity.id, date: open.date, skip })} />
      )}
      {editing && <ActivityForm key={editing.id ?? 'new'} initial={editing} onClose={() => setEditing(null)} />}
      {editingUs && (
        <AgendaForm key={editingUs.id ?? 'new'} initial={editingUs} onClose={() => setEditingUs(null)}
          onSave={async (item) => { const err = await agenda.save({ item }); if (!err) setEditingUs(null); return err }}
          onRemove={async (id) => { await agenda.save({ remove: id }); setEditingUs(null) }} />
      )}
    </>
  )
}

function merge(occs: Occurrence[], ours: AgendaItem[]): (Occurrence | AgendaItem)[] {
  const t = (x: Occurrence | AgendaItem) => ('activity' in x ? x.activity.time : x.time ?? '00:00')
  return [...occs, ...ours].sort((a, b) => t(a).localeCompare(t(b)))
}

// ---------- cards ----------

function ActivityCard({ occ, me, onOpen }: { occ: Occurrence; me?: string; onOpen?: () => void }) {
  const { state } = useStore()
  const a = occ.activity
  const people = a.memberIds.map((id) => state.members.find((m) => m.id === id)).filter((m): m is Member => !!m)
  const to = rideLabel(state, occ.rideTo)
  const back = rideLabel(state, occ.rideBack)
  const Wrap = onOpen ? 'button' : 'div'
  return (
    <Wrap onClick={onOpen} className={`text-right w-full rounded-2xl border p-3 flex gap-3 items-start ${occ.cancelled ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-slate-200'}`}>
      <span className="text-3xl w-10 text-center">{a.icon}</span>
      <div className="flex-1 min-w-0">
        <div className={`font-semibold ${occ.cancelled ? 'line-through' : ''}`}>{a.title}</div>
        <div className="text-sm text-slate-500">
          {whenLabel(a)}{a.place ? ` · 📍 ${a.place}` : ''}{occ.cancelled ? ' · בוטל ביום הזה' : ''}
        </div>
        {(!me || !a.memberIds.includes(me)) && (
          <div className="flex items-center gap-1 mt-1.5">
            {people.map((m) => <Avatar key={m.id} member={m} size="sm" />)}
            <span className="text-sm text-slate-600 mr-1">{people.map((m) => m.name).join(', ')}</span>
          </div>
        )}
        {!occ.cancelled && !a.noRide && (
          <div className="text-sm mt-1.5">
            🚗 הלוך: <b className={to ? '' : 'text-rose-600'}>{to ?? 'עוד לא נקבע'}</b>
            {' · '}חזור: <b className={back ? '' : 'text-rose-600'}>{back ?? 'עוד לא נקבע'}</b>
          </div>
        )}
        {!occ.cancelled && !!a.bring?.length && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {a.bring.map((b) => <span key={b} className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-full px-2 py-0.5">{b}</span>)}
          </div>
        )}
        {a.note && <div className="text-sm text-slate-600 mt-1">{a.note}</div>}
      </div>
    </Wrap>
  )
}

/** Who drives on this day only (the activity's usual driver stays). */
function RidePicker({ occ, leg, compact }: { occ: Occurrence; leg: 'to' | 'back'; compact?: boolean }) {
  const { state, dispatch } = useStore()
  const current = leg === 'to' ? occ.rideTo : occ.rideBack
  const kids = occ.activity.memberIds.map((id) => state.members.find((m) => m.id === id)?.name).filter(Boolean).join(', ')
  return (
    <div className={compact ? 'flex items-center gap-2 py-1 flex-wrap' : 'mb-3'}>
      <span className={compact ? 'text-rose-900' : 'text-sm font-semibold'}>
        {compact ? `${occ.activity.time} ${occ.activity.icon} ${kids} – ${leg === 'to' ? 'הלוך' : 'חזור'}:` : leg === 'to' ? '🚗 הלוך' : '🚗 חזור'}
      </span>
      <div className="flex gap-1 flex-wrap">
        {rideOptions(state).map((o) => (
          <button key={o.id} onClick={() => dispatch({ type: 'setRide', id: occ.activity.id, date: occ.date, leg, who: current === o.id ? '' : o.id })}
            className={`rounded-full px-2.5 py-1 text-xs border ${current === o.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200'}`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function OccurrenceSheet({ occ, onClose, onEdit, onSkip }: { occ: Occurrence; onClose: () => void; onEdit: () => void; onSkip: (skip: boolean) => void }) {
  const a = occ.activity
  return (
    <Sheet open onClose={onClose} title={`${a.icon} ${a.title} · ${dayTitle(occ.date)}`}>
      <ActivityCard occ={occ} />
      <div className="h-4" />
      {!occ.cancelled && !a.noRide && (
        <>
          <div className="text-xs text-slate-500 mb-2">מי מסיע ביום הזה (שאר השבועות לא משתנים):</div>
          <RidePicker occ={occ} leg="to" />
          <RidePicker occ={occ} leg="back" />
        </>
      )}
      <div className="grid gap-2 mt-2">
        {!a.date && (
          <button className={occ.cancelled ? btnPrimary : 'rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold py-3'} onClick={() => onSkip(!occ.cancelled)}>
            {occ.cancelled ? '↩️ להחזיר – כן מתקיים ביום הזה' : '🚫 לא מתקיים ביום הזה'}
          </button>
        )}
        <button className={btnGhost} onClick={onEdit}>✏️ לערוך {a.date ? '' : '(כל השבועות)'}</button>
      </div>
    </Sheet>
  )
}

// ---------- forms ----------

function DaysPicker({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {HE_DAY_LETTERS.map((l, i) => (
        <button key={i} type="button" onClick={() => onChange(days.includes(i) ? days.filter((d) => d !== i) : [...days, i].sort())}
          className={`rounded-xl py-2 text-sm border ${days.includes(i) ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200'}`}>{l}</button>
      ))}
    </div>
  )
}

function RepeatPicker({ weekly, date, days, onWeekly, onDate, onDays }: {
  weekly: boolean; date?: string; days: number[]; onWeekly: (w: boolean) => void; onDate: (d: string) => void; onDays: (d: number[]) => void
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2 mb-2">
        <button type="button" onClick={() => onWeekly(true)} className={`rounded-xl py-2 text-sm border ${weekly ? 'bg-slate-800 text-white border-slate-800' : 'bg-white border-slate-200'}`}>🔁 קבוע כל שבוע</button>
        <button type="button" onClick={() => onWeekly(false)} className={`rounded-xl py-2 text-sm border ${!weekly ? 'bg-slate-800 text-white border-slate-800' : 'bg-white border-slate-200'}`}>📌 פעם אחת</button>
      </div>
      {weekly ? <DaysPicker days={days} onChange={onDays} /> : <input type="date" className={inputCls} value={date ?? ''} onChange={(e) => onDate(e.target.value)} />}
    </>
  )
}

function ActivityForm({ initial, onClose }: { initial: Partial<Activity>; onClose: () => void }) {
  const { state, dispatch } = useStore()
  const [f, setF] = useState<Partial<Activity>>({ bring: [], ...initial })
  const [weekly, setWeekly] = useState(initial.id ? !initial.date : false)
  const [custom, setCustom] = useState('')
  const set = <K extends keyof Activity>(k: K, v: Activity[K]) => setF((p) => ({ ...p, [k]: v }))
  const toggle = (id: string) => set('memberIds', (f.memberIds ?? []).includes(id) ? (f.memberIds ?? []).filter((x) => x !== id) : [...(f.memberIds ?? []), id])
  const bring = f.bring ?? []
  const toggleBring = (b: string) => set('bring', bring.includes(b) ? bring.filter((x) => x !== b) : [...bring, b])
  const fallbackDate = f.date ?? dayKey()
  const [allDay, setAllDay] = useState(!!initial.id && !initial.time)
  const ok = !!f.title?.trim() && (allDay || !!f.time) && !!f.memberIds?.length && (weekly ? !!f.days?.length : !!f.date)
  // Only the parents going (a swim, a trip) – no ride question.
  const onlyParents = !!f.memberIds?.length && f.memberIds.every((id) => state.members.find((m) => m.id === id)?.role === 'parent')
  const save = () => {
    dispatch({ type: 'saveActivity', activity: { ...f, time: allDay ? '' : f.time, noRide: onlyParents ? true : f.noRide, date: weekly ? undefined : f.date, dateEnd: weekly ? undefined : f.dateEnd, days: weekly ? f.days ?? [] : [] } })
    onClose()
  }
  // Quick buttons, like on the day itself: tap again to clear.
  const ride = (leg: 'rideTo' | 'rideBack') => (
    <div className="flex flex-wrap gap-1.5">
      {rideOptions(state).map((o) => (
        <button key={o.id} type="button" onClick={() => set(leg, f[leg] === o.id ? undefined : o.id)}
          className={`rounded-full px-3 py-1.5 text-sm border ${f[leg] === o.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200'}`}>{o.label}</button>
      ))}
    </div>
  )
  return (
    <Sheet open onClose={onClose} title={initial.id ? 'עריכה' : 'חוג / שיעור / אירוע'}>
      <Field label="מה?">
        <input className={inputCls} value={f.title ?? ''} onChange={(e) => set('title', e.target.value)} placeholder="למשל: כדורגל, אנגלית, הלכתי לשחות, אמא באילת" />
      </Field>
      <Field group label="אייקון"><IconPicker groups={ACTIVITY_ICONS} value={f.icon} onChange={(i) => set('icon', i)} /></Field>
      <Field group label="מי? (אפשר גם אתם)">
        <div className="flex flex-wrap gap-2">
          {state.members.map((m) => (
            <button key={m.id} type="button" onClick={() => toggle(m.id)}
              className={`flex items-center gap-1.5 rounded-full pl-3 pr-1 py-1 border ${(f.memberIds ?? []).includes(m.id) ? 'bg-indigo-50 border-indigo-400' : 'bg-white border-slate-200'}`}>
              <Avatar member={m} size="sm" />{m.name}
            </button>
          ))}
        </div>
      </Field>
      <Field group label="מתי?">
        <RepeatPicker weekly={weekly} date={f.date} days={f.days ?? []}
          onWeekly={(w) => { setWeekly(w); if (!w && !f.date) set('date', fallbackDate); if (w && !f.days?.length && f.date) set('days', [parseDay(f.date).getDay()]) }}
          onDate={(d) => set('date', d)} onDays={(d) => set('days', d)} />
      </Field>
      {!weekly && (
        <label className="grid gap-1 mb-3">
          <span className="text-sm font-medium">עד תאריך (לכמה ימים – למשל נסיעה. לא חובה)</span>
          <input type="date" className={inputCls} min={f.date} value={f.dateEnd ?? ''} onChange={(e) => set('dateEnd', e.target.value || undefined)} />
        </label>
      )}
      <label className="flex items-center gap-2 mb-2 text-sm">
        <input type="checkbox" checked={allDay} onChange={(e) => { setAllDay(e.target.checked); set('time', e.target.checked ? '' : '17:00'); if (e.target.checked) set('end', undefined) }} className="w-5 h-5 accent-indigo-600" />
        כל היום (בלי שעה)
      </label>
      {!allDay && (
        <div className="grid grid-cols-2 gap-2 mb-4">
          <label className="grid gap-1"><span className="text-sm font-medium">משעה</span><input type="time" className={inputCls} value={f.time ?? ''} onChange={(e) => set('time', e.target.value)} /></label>
          <label className="grid gap-1"><span className="text-sm font-medium">עד (לא חובה)</span><input type="time" className={inputCls} value={f.end ?? ''} onChange={(e) => set('end', e.target.value || undefined)} /></label>
        </div>
      )}
      <Field label="איפה? (לא חובה)">
        <input className={inputCls} value={f.place ?? ''} onChange={(e) => set('place', e.target.value)} placeholder="למשל: מגרש בית הספר" />
      </Field>
      {!onlyParents && <Field group label="🚗 הסעה">
        <label className="flex items-center gap-2 mb-2 text-sm">
          <input type="checkbox" checked={!!f.noRide} onChange={(e) => set('noRide', e.target.checked || undefined)} className="w-5 h-5 accent-indigo-600" />
          לא צריך הסעה (בבית הספר, בזום…)
        </label>
        {!f.noRide && (
          <div className="grid gap-3">
            <div><div className="text-xs text-slate-500 mb-1">הלוך – מי מסיע בדרך כלל (בלי בחירה = עוד לא יודעים)</div>{ride('rideTo')}</div>
            <div><div className="text-xs text-slate-500 mb-1">חזור</div>{ride('rideBack')}</div>
          </div>
        )}
        {!f.noRide && <Drivers />}
      </Field>}
      {!onlyParents && <Field group label="🎒 מה לקחת?">
        <div className="flex flex-wrap gap-1.5">
          {[...BRING_PRESETS, ...bring.filter((b) => !BRING_PRESETS.includes(b))].map((b) => (
            <button key={b} type="button" onClick={() => toggleBring(b)}
              className={`rounded-full px-3 py-1.5 text-sm border ${bring.includes(b) ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-white border-slate-200'}`}>{b}</button>
          ))}
        </div>
        <div className="flex gap-2 mt-2">
          <input className={inputCls} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="משהו אחר… (למשל: נעלי כדורגל)" maxLength={30} />
          <button type="button" className={btnGhost} disabled={!custom.trim()} onClick={() => { toggleBring(custom.trim()); setCustom('') }}>הוספה</button>
        </div>
      </Field>}
      <Field label="הערה (לא חובה)">
        <input className={inputCls} value={f.note ?? ''} onChange={(e) => set('note', e.target.value)} placeholder="למשל: לשלם למאמן בסוף החודש" maxLength={120} />
      </Field>
      {weekly && (
        <div className="grid grid-cols-2 gap-2 mb-4">
          <label className="grid gap-1"><span className="text-sm font-medium">מתחיל ב (לא חובה)</span><input type="date" className={inputCls} value={f.from ?? ''} onChange={(e) => set('from', e.target.value || undefined)} /></label>
          <label className="grid gap-1"><span className="text-sm font-medium">נגמר ב (לא חובה)</span><input type="date" className={inputCls} value={f.until ?? ''} onChange={(e) => set('until', e.target.value || undefined)} /></label>
        </div>
      )}
      <div className="flex gap-2">
        <button className={`${btnPrimary} flex-1`} disabled={!ok} onClick={save}>שמירה</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
      {initial.id && <DeleteButton label={`למחוק את "${initial.title}"${initial.date ? '' : ' מכל השבועות'}`} onDelete={() => { dispatch({ type: 'removeActivity', id: initial.id! }); onClose() }} />}
    </Sheet>
  )
}

function AgendaForm({ initial, onClose, onSave, onRemove }: {
  initial: Partial<AgendaItem>; onClose: () => void; onSave: (i: Partial<AgendaItem>) => Promise<string | null>; onRemove: (id: string) => void
}) {
  const [f, setF] = useState<Partial<AgendaItem>>(initial)
  const [weekly, setWeekly] = useState(initial.id ? !initial.date : false)
  const [err, setErr] = useState<string | null>(null)
  const set = <K extends keyof AgendaItem>(k: K, v: AgendaItem[K]) => setF((p) => ({ ...p, [k]: v }))
  const ok = !!f.title?.trim() && (weekly ? !!f.days?.length : !!f.date)
  return (
    <Sheet open onClose={onClose} title={initial.id ? '💑 עריכה' : '💑 רק לשניכם'}>
      <p className="text-sm text-slate-500 mb-3">נשמר בנפרד ומוצג רק כשנכנסים עם קוד הורה. הילדים לא רואים ולא מקבלים את זה.</p>
      <Field label="מה?">
        <input className={inputCls} value={f.title ?? ''} onChange={(e) => set('title', e.target.value)} placeholder="למשל: ערב זוגי, ארוחה עם חברים" />
      </Field>
      <Field group label="אייקון"><IconPicker groups={AGENDA_ICONS} value={f.icon} onChange={(i) => set('icon', i)} /></Field>
      <Field group label="מתי?">
        <RepeatPicker weekly={weekly} date={f.date} days={f.days ?? []}
          onWeekly={(w) => { setWeekly(w); if (!w && !f.date) set('date', dayKey()) }} onDate={(d) => set('date', d)} onDays={(d) => set('days', d)} />
      </Field>
      <div className="grid grid-cols-2 gap-2 mb-4">
        <label className="grid gap-1"><span className="text-sm font-medium">משעה (לא חובה)</span><input type="time" className={inputCls} value={f.time ?? ''} onChange={(e) => set('time', e.target.value || undefined)} /></label>
        <label className="grid gap-1"><span className="text-sm font-medium">עד</span><input type="time" className={inputCls} value={f.end ?? ''} onChange={(e) => set('end', e.target.value || undefined)} /></label>
      </div>
      <Field label="הערה (לא חובה)">
        <input className={inputCls} value={f.note ?? ''} onChange={(e) => set('note', e.target.value)} maxLength={120} placeholder="למשל: להזמין בייביסיטר" />
      </Field>
      {err && <div className="text-rose-600 text-sm mb-2">{err}</div>}
      <div className="flex gap-2">
        <button className="flex-1 rounded-2xl bg-rose-500 text-white font-semibold py-3 disabled:opacity-50" disabled={!ok}
          onClick={async () => setErr(await onSave({ ...f, date: weekly ? undefined : f.date, days: weekly ? f.days ?? [] : [] }))}>שמירה</button>
        <button className={btnGhost} onClick={onClose}>ביטול</button>
      </div>
      {initial.id && <DeleteButton label="למחוק" onDelete={() => onRemove(initial.id!)} />}
    </Sheet>
  )
}

function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false)
  return sure ? (
    <div className="flex gap-2 mt-3">
      <button className="flex-1 rounded-2xl bg-rose-600 text-white font-semibold py-2.5" onClick={onDelete}>כן, למחוק</button>
      <button className={btnGhost} onClick={() => setSure(false)}>לא</button>
    </div>
  ) : (
    <button className="w-full mt-3 text-rose-600 text-sm py-2" onClick={() => setSure(true)}>🗑️ {label}</button>
  )
}


/** Other people who drive the kids (grandma, a neighbour…) – added once, then picked like a parent. */
function Drivers() {
  const { state, dispatch } = useStore()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('👵')
  const list = state.drivers ?? []
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-indigo-600 mt-2">
        + עוד מסיעים (סבתא, שכנים…){list.length ? ` · ${list.map((d) => d.icon + ' ' + d.name).join(', ')}` : ''}
      </button>
    )
  }
  return (
    <div className="mt-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
      <div className="text-xs text-slate-500 mb-2">מי עוד מסיע את הילדים? (מופיע לבחירה בכל החוגים)</div>
      {list.map((d) => (
        <div key={d.id} className="flex items-center gap-2 py-1 text-sm">
          <span className="text-lg">{d.icon}</span><span className="flex-1">{d.name}</span>
          <button type="button" onClick={() => dispatch({ type: 'removeDriver', id: d.id })} className="text-slate-400 px-2" aria-label={`להסיר את ${d.name}`}>✕</button>
        </div>
      ))}
      <div className="flex gap-1 my-2">
        {['👵', '👴', '👩', '👨', '🧑', '🚐'].map((i) => (
          <button key={i} type="button" onClick={() => setIcon(i)} className={`w-9 h-9 rounded-lg text-lg ${icon === i ? 'bg-indigo-100 ring-2 ring-indigo-400' : 'bg-white'}`}>{i}</button>
        ))}
      </div>
      <div className="flex gap-2">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="למשל: סבתא, השכנה" maxLength={30} />
        <button type="button" className={btnPrimary} disabled={!name.trim()} onClick={() => { dispatch({ type: 'saveDriver', name, icon }); setName('') }}>הוספה</button>
      </div>
    </div>
  )
}

// ---------- on the child's home screen ----------

/** "📅 היום: ⚽ כדורגל 17:00 · 🎒 אוכל, מים · 🚗 אבא". In the evening – also tomorrow, to pack the bag. */
export function TodayActivities({ member, onOpen }: { member: Member; onOpen: () => void }) {
  const { state } = useStore()
  const today = dayKey()
  const evening = new Date().getHours() >= 17
  const now = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`
  const todays = dayActivities(state, today, member.id).filter((o) => !o.cancelled && (!o.activity.time || (o.activity.end ?? o.activity.time) >= now))
  const tomorrow = evening ? dayActivities(state, addDays(today, 1), member.id).filter((o) => !o.cancelled) : []
  if (!todays.length && !tomorrow.length) return null
  const line = (o: Occurrence) => {
    const to = rideLabel(state, o.rideTo)
    return (
      <div key={o.activity.id + o.date} className="py-1.5">
        <div className="font-semibold">{o.activity.icon} {o.activity.title} · {whenLabel(o.activity)}</div>
        <div className="text-sm opacity-80">
          {o.activity.bring?.length ? `🎒 לקחת: ${o.activity.bring.join(', ')}` : ''}
          {o.activity.bring?.length && to && !o.activity.noRide ? ' · ' : ''}
          {to && !o.activity.noRide ? `🚗 מסיע: ${to}` : ''}
        </div>
      </div>
    )
  }
  return (
    <button onClick={onOpen} className="w-full text-right rounded-3xl bg-sky-50 border border-sky-200 text-sky-950 p-4 mb-5">
      {todays.length > 0 && (<><div className="text-xs font-bold text-sky-700 mb-1">📅 היום</div>{todays.map(line)}</>)}
      {tomorrow.length > 0 && (<><div className="text-xs font-bold text-sky-700 mt-2 mb-1">🌙 מחר – כדאי להכין את התיק</div>{tomorrow.map(line)}</>)}
    </button>
  )
}
