import { useCallback, useEffect, useState } from 'react'
import { Avatar, Field, Section, Sheet, btnGhost, btnPrimary, inputCls, pal } from '../components/ui'
import { HE_DAY_LETTERS, addDays, dayKey, parseDay } from '../lib/game'
import {
  ACTIVITY_ICONS, AGENDA_ICONS, BRING_PRESETS, HE_DAY_NAMES, agendaOn, rideOptions, dayActivities, dayTitle,
  missingRides, rideLabel, weekDays, whenLabel, type Occurrence,
} from '../lib/schedule'
import { api, useStore } from '../store'
import { IconPicker } from '../components/IconPicker'
import { datesOn } from '../lib/family'
import type { Activity, AgendaItem, Member } from '../types'
import { clockDate } from '../lib/clock'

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

const he = (d: string, o: Intl.DateTimeFormatOptions) => parseDay(d).toLocaleDateString('he-IL', o)
const nowHM = () => { const n = clockDate(); return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}` }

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
  const week = weekDays(day)
  const dates = filter === 'us' ? [] : datesOn(state, day)
  const items = merge(occs, ours)
  const allDay = items.filter((x) => !('activity' in x ? x.activity.time : x.time))
  const timed = items.filter((x) => !!('activity' in x ? x.activity.time : x.time))
  const n = occs.filter((o) => !o.cancelled).length + ours.length
  const past = (end?: string, start?: string) => day < today || (day === today && !!(end ?? start) && (end ?? start)! < nowHM())
  const monthLabel = he(week[0], { month: 'long' }) === he(week[6], { month: 'long' })
    ? he(week[0], { month: 'long', year: 'numeric' })
    : `${he(week[0], { month: 'long' })} – ${he(week[6], { month: 'long', year: 'numeric' })}`

  return (
    <div className="min-w-0">
      {/* the week */}
      <div className="bg-white rounded-3xl border border-slate-200 p-3 mb-3 shadow-sm">
        <div className="flex items-center gap-2 mb-2">
          <button onClick={() => setDay(addDays(day, -7))} className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 text-lg" aria-label="שבוע קודם">›</button>
          <div className="flex-1 text-center font-bold text-slate-800">{monthLabel}</div>
          <button onClick={() => setDay(addDays(day, 7))} className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 text-lg" aria-label="שבוע הבא">‹</button>
        </div>
        <div className="grid grid-cols-7 gap-0.5">
          {week.map((d) => {
            const c = count(d)
            const on = d === day
            return (
              <button key={d} onClick={() => setDay(d)} className="min-w-0 flex flex-col items-center gap-0.5 py-1">
                <span className={`text-[11px] ${d === today ? 'text-indigo-600 font-bold' : 'text-slate-400'}`}>{HE_DAY_LETTERS[parseDay(d).getDay()]}</span>
                <span className={`w-9 h-9 rounded-full flex items-center justify-center font-semibold ${on ? 'bg-indigo-600 text-white shadow' : d === today ? 'text-indigo-600 ring-2 ring-indigo-200' : 'text-slate-700'}`}>
                  {Number(d.slice(8, 10))}
                </span>
                <span className="h-1.5 flex gap-0.5">{Array.from({ length: Math.min(c, 3) }, (_, i) => <i key={i} className="w-1.5 h-1.5 rounded-full bg-indigo-300" />)}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* whose */}
      {!parent && (
        <div className="grid grid-cols-2 gap-1 mb-4 bg-slate-200/60 rounded-full p-1">
          {[{ v: true, label: '🙋 שלי' }, { v: false, label: '👨‍👩‍👧‍👦 כל המשפחה' }].map((o) => (
            <button key={o.label} onClick={() => setMine(o.v)} className={`rounded-full py-1.5 text-sm font-semibold ${mine === o.v ? 'bg-white shadow-sm' : 'text-slate-500'}`}>{o.label}</button>
          ))}
        </div>
      )}
      {parent && (
        <div className="flex gap-1.5 overflow-x-auto pb-1 mb-4 [scrollbar-width:none]">
          {[{ id: 'all', label: 'כולם', icon: '👨‍👩‍👧‍👦' }, ...kids.map((k) => ({ id: k.id, label: k.name, icon: k.emoji })), ...state.members.filter((m) => m.role === 'parent').map((p) => ({ id: p.id, label: p.name, icon: p.emoji })), { id: 'us', label: 'שלנו', icon: '💑' }].map((c) => (
            <button key={c.id} onClick={() => setFilter(c.id)}
              className={`shrink-0 rounded-full pl-3 pr-1.5 py-1 text-sm flex items-center gap-1.5 border ${filter === c.id ? (c.id === 'us' ? 'bg-rose-500 text-white border-rose-500' : 'bg-slate-800 text-white border-slate-800') : 'bg-white border-slate-200 text-slate-700'}`}>
              <span className="text-base">{c.icon}</span>{c.label}
            </button>
          ))}
        </div>
      )}

      {/* the day */}
      <div className="flex items-end gap-2 mb-3 px-1">
        <div className="flex-1">
          <div className="text-xl font-bold text-slate-900">
            יום {HE_DAY_NAMES[parseDay(day).getDay()]}
            {day === today && <span className="text-xs font-semibold bg-indigo-100 text-indigo-700 rounded-full px-2 py-0.5 mr-2 align-middle">היום</span>}
            {day === addDays(today, 1) && <span className="text-xs font-semibold bg-slate-100 text-slate-600 rounded-full px-2 py-0.5 mr-2 align-middle">מחר</span>}
          </div>
          <div className="text-sm text-slate-500">{he(day, { day: 'numeric', month: 'long' })}{n ? ` · ${n === 1 ? 'דבר אחד' : `${n} דברים`}` : ''}</div>
        </div>
        {day !== today && <button onClick={() => setDay(today)} className="text-sm text-indigo-600 font-semibold bg-indigo-50 rounded-full px-3 py-1">להיום</button>}
      </div>

      {missing.length > 0 && filter !== 'us' && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 mb-3 text-sm">
          <div className="font-semibold text-rose-800 mb-1">🚗 צריך לקבוע מי מסיע</div>
          {missing.map(({ occ, leg }) => <RidePicker key={occ.activity.id + leg} occ={occ} leg={leg} compact />)}
        </div>
      )}

      {(dates.length > 0 || allDay.length > 0) && (
        <div className="grid gap-1.5 mb-3">
          {dates.map((d) => (
            <div key={d.id} className="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center gap-2">
              <span className="text-xl">{d.icon}</span>
              <span className="font-semibold flex-1">{d.title}{d.age ? ` (${d.age})` : ''}</span>
            </div>
          ))}
          {allDay.map((x) => 'activity' in x
            ? <ActivityCard key={x.activity.id} occ={x} me={parent ? undefined : member.id} onOpen={parent ? () => setOpen(x) : undefined} />
            : <AgendaCard key={x.id} item={x} onOpen={() => setEditingUs(x)} />)}
        </div>
      )}

      {timed.length > 0 && (
        <div className="grid gap-2 mb-3">
          {timed.map((x) => {
            const t = 'activity' in x ? x.activity : x
            const done = past(t.end, t.time)
            return (
              <div key={'activity' in x ? x.activity.id : x.id} className={`flex gap-2 items-stretch ${done ? 'opacity-60' : ''}`}>
                <div className="w-12 shrink-0 text-center pt-3" dir="ltr">
                  <div className="font-bold text-slate-800 leading-none">{t.time}</div>
                  {t.end && <div className="text-[11px] text-slate-400 mt-1">{t.end}</div>}
                </div>
                <div className="flex-1 min-w-0">
                  {'activity' in x
                    ? <ActivityCard occ={x} me={parent ? undefined : member.id} onOpen={parent ? () => setOpen(x) : undefined} hideTime />
                    : <AgendaCard item={x} onOpen={() => setEditingUs(x)} hideTime />}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {!items.length && !dates.length && (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 py-8 text-center text-slate-400 mb-3">
          <div className="text-3xl mb-1">🌤️</div>
          {parent ? 'יום פנוי – אין כלום ביום הזה' : mine ? 'אין לך כלום ביום הזה' : 'אין כלום ביום הזה'}
        </div>
      )}

      {parent && (
        <>
          <div className="grid grid-cols-2 gap-2 mb-6">
            <button className={btnPrimary} onClick={() => setEditing({ date: day, days: [], memberIds: filter !== 'all' && filter !== 'us' ? [filter] : [], icon: filter === member.id || state.members.find((m) => m.id === filter)?.role === 'parent' ? '🏋️' : '⚽', time: '17:00' })}>+ חוג / אירוע</button>
            <button className="rounded-2xl bg-rose-500 text-white font-semibold py-3" onClick={() => setEditingUs({ date: day, days: [], icon: '💑' })}>+ 💑 רק לנו</button>
          </div>
          {weekly.length > 0 && (
            <Section title="🔁 קבוע כל שבוע" aside={weekly.length}>
              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                {[0, 1, 2, 3, 4, 5, 6].map((wd) => {
                  const list = weekly.filter((a) => a.days.includes(wd)).sort((a, b) => a.time.localeCompare(b.time))
                  if (!list.length) return null
                  return (
                    <div key={wd} className="flex gap-3 px-3 py-2">
                      <div className="w-12 shrink-0 text-sm font-bold text-slate-500 pt-1.5">{HE_DAY_NAMES[wd]}</div>
                      <div className="flex-1 min-w-0 grid gap-0.5">
                        {list.map((a) => (
                          <button key={a.id} onClick={() => setEditing(a)} className="text-right flex items-center gap-2 py-1 text-sm min-w-0">
                            <span className="text-slate-500 w-11 shrink-0" dir="ltr">{a.time}</span>
                            <span className="text-lg">{a.icon}</span>
                            <span className="font-semibold truncate">{a.title}</span>
                            <span className="text-slate-400 truncate">{a.memberIds.map((id) => byId(id)?.name).join(', ')}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
              <p className="text-xs text-slate-400 mt-2 px-1">לוחצים על חוג כדי לשנות אותו לכל השבועות. 💑 מה שתרשמו "רק לנו" נשמר בנפרד – הילדים לא רואים אותו, גם לא בטלפון שלהם.</p>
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
    </div>
  )
}

function merge(occs: Occurrence[], ours: AgendaItem[]): (Occurrence | AgendaItem)[] {
  const t = (x: Occurrence | AgendaItem) => ('activity' in x ? x.activity.time : x.time ?? '00:00')
  return [...occs, ...ours].sort((a, b) => t(a).localeCompare(t(b)))
}

// ---------- cards ----------

function AgendaCard({ item: x, onOpen, hideTime }: { item: AgendaItem; onOpen: () => void; hideTime?: boolean }) {
  return (
    <button onClick={onOpen} className="w-full text-right rounded-2xl bg-rose-50 border border-rose-200 p-3 flex gap-3 items-start">
      <span className="text-2xl">{x.icon}</span>
      <div className="flex-1 min-w-0">
        <div className="font-semibold">{x.title}</div>
        <div className="text-xs text-rose-800/70 mt-0.5">{hideTime ? '' : `${whenLabel(x)} · `}{x.days.length ? 'כל שבוע · ' : ''}רק לשניכם 💑</div>
        {x.note && <div className="text-sm text-slate-600 mt-1">{x.note}</div>}
      </div>
    </button>
  )
}

function RidePill({ label, who }: { label: string; who: string | null }) {
  return (
    <span className={`text-xs rounded-full px-2 py-0.5 border ${who ? 'bg-slate-50 border-slate-200 text-slate-700' : 'bg-rose-50 border-rose-200 text-rose-700 font-semibold'}`}>
      {label}: {who ?? 'מי מסיע?'}
    </span>
  )
}

function ActivityCard({ occ, me, onOpen, hideTime }: { occ: Occurrence; me?: string; onOpen?: () => void; hideTime?: boolean }) {
  const { state } = useStore()
  const a = occ.activity
  const people = a.memberIds.map((id) => state.members.find((m) => m.id === id)).filter((m): m is Member => !!m)
  const to = rideLabel(state, occ.rideTo)
  const back = rideLabel(state, occ.rideBack)
  const Wrap = onOpen ? 'button' : 'div'
  const when = hideTime ? (a.date && a.dateEnd && a.dateEnd > a.date ? whenLabel(a).split(' · ').slice(1).join(' · ') : '') : whenLabel(a)
  const sub = [when, a.place ? `📍 ${a.place}` : '', occ.cancelled ? 'לא מתקיים ביום הזה' : ''].filter(Boolean).join(' · ')
  return (
    <Wrap onClick={onOpen} className={`text-right w-full rounded-2xl border overflow-hidden flex ${occ.cancelled ? 'bg-slate-50 border-slate-200 opacity-60' : 'bg-white border-slate-200 shadow-sm'}`}>
      <span className="w-1.5 shrink-0 flex flex-col">{people.map((m) => <i key={m.id} className={`flex-1 ${pal(m).bar}`} />)}</span>
      <div className="flex-1 min-w-0 p-3 flex gap-3 items-start">
        <span className="text-2xl w-8 text-center shrink-0">{a.icon}</span>
        <div className="flex-1 min-w-0">
          <div className={`font-semibold text-slate-900 ${occ.cancelled ? 'line-through' : ''}`}>{a.title}</div>
          {sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}
          {(!me || !a.memberIds.includes(me)) && people.length > 0 && (
            <div className="flex items-center gap-1.5 mt-1.5 text-sm text-slate-600">
              <span className="flex -space-x-2 space-x-reverse">{people.map((m) => <Avatar key={m.id} member={m} size="sm" />)}</span>
              <span className="truncate">{people.map((m) => m.name).join(', ')}</span>
            </div>
          )}
          {!occ.cancelled && !a.noRide && (
            <div className="flex flex-wrap gap-1 mt-2">
              <RidePill label="🚗 הלוך" who={to} />
              <RidePill label="🏠 חזור" who={back} />
            </div>
          )}
          {!occ.cancelled && !!a.bring?.length && (
            <div className="flex flex-wrap items-center gap-1 mt-1.5">
              <span className="text-xs text-amber-800">🎒</span>
              {a.bring.map((b) => <span key={b} className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-full px-2 py-0.5">{b}</span>)}
            </div>
          )}
          {a.note && <div className="text-xs text-slate-600 mt-1.5 bg-slate-50 rounded-lg px-2 py-1">📝 {a.note}</div>}
        </div>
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
  const evening = clockDate().getHours() >= 17
  const now = `${String(clockDate().getHours()).padStart(2, '0')}:${String(clockDate().getMinutes()).padStart(2, '0')}`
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
