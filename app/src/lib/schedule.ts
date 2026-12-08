import type { Activity, AgendaItem, AppState } from '../types'
import { addDays, dayKey, parseDay } from './game'

// ---------- the family week: classes, lessons, events (📅) ----------

export const HE_DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/
export const DATE = /^\d{4}-\d{2}-\d{2}$/

/** Who drives: a parent's id, or one of these. Empty = nobody decided yet. */
export const RIDE_CARPOOL = 'carpool'
export const RIDE_SELF = 'self'
export const RIDE_TAXI = 'taxi'
/** Another driver from `state.drivers`: 'd:<id>'. */
export const driverRide = (id: string) => `d:${id}`

/** Everyone who can be picked as the driver: parents, other drivers (סבתא…), carpool, taxi, on their own. */
export function rideOptions(state: AppState): { id: string; label: string }[] {
  return [
    ...state.members.filter((m) => m.role === 'parent').map((p) => ({ id: p.id, label: p.name })),
    ...(state.drivers ?? []).map((d) => ({ id: driverRide(d.id), label: `${d.icon} ${d.name}` })),
    { id: RIDE_CARPOOL, label: '👥 הסעה משותפת' },
    { id: RIDE_TAXI, label: '🚕 מונית (Gett)' },
    { id: RIDE_SELF, label: '🚶 לבד / ברגל' },
  ]
}

export const BRING_PRESETS = ['🥪 אוכל', '💧 בקבוק מים', '👕 בגדי ספורט', '⚽ ציוד', '📖 ספר / מחברת', '💰 כסף', '📄 אישור הורים', '🩱 בגד ים']

export const ACTIVITY_ICONS: { name: string; icons: string[] }[] = [
  { name: 'ספורט', icons: ['⚽', '🏀', '🏐', '🎾', '🏊', '🤸', '🥋', '🩰', '💃', '🚴', '🏋️', '🧘', '⛸️', '🏇'] },
  { name: 'מוזיקה ואומנות', icons: ['🎹', '🎸', '🥁', '🎻', '🎺', '🎤', '🎨', '🎭', '📷', '🧶'] },
  { name: 'לימודים', icons: ['🇬🇧', '🧮', '📖', '✏️', '🧪', '💻', '♟️', '🏫', '🧠'] },
  { name: 'בריאות', icons: ['🩺', '🦷', '👓', '💇', '💉', '🧑‍⚕️'] },
  { name: 'משפחה וחברים', icons: ['🎂', '🎉', '🎁', '👵', '👴', '🤝', '🍽️', '🍕', '🛍️', '🕍', '🕯️', '🐶'] },
  { name: 'עבודה ונסיעות', icons: ['💼', '🚗', '🚌', '✈️', '🏖️', '🧳', '⛺', '🏨'] },
]
export const AGENDA_ICONS: { name: string; icons: string[] }[] = [
  { name: 'לנו', icons: ['💑', '🍷', '🍽️', '🎬', '🎭', '🎵', '☕', '🏋️', '🚶', '🧘', '💆', '💼', '🩺', '🎂', '✈️', '🏖️', '🛍️', '📞'] },
]

export interface Occurrence {
  activity: Activity
  date: string
  cancelled: boolean
  rideTo: string
  rideBack: string
}

export function occursOn(a: Activity, date: string): boolean {
  if (a.date) return date >= a.date && date <= (a.dateEnd ?? a.date)
  if (a.until && date > a.until) return false
  if (a.from && date < a.from) return false
  return a.days.includes(parseDay(date).getDay())
}

export function agendaOn(items: AgendaItem[], date: string): AgendaItem[] {
  return items
    .filter((i) => (i.date ? i.date === date : i.days.includes(parseDay(date).getDay())))
    .sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
}

/** What happens on a day (for one member, or everyone), by time. */
export function dayActivities(state: AppState, date: string, memberId?: string): Occurrence[] {
  return (state.activities ?? [])
    .filter((a) => occursOn(a, date) && (!memberId || a.memberIds.includes(memberId)))
    .map((a) => ({
      activity: a,
      date,
      cancelled: !!a.skip?.includes(date),
      rideTo: a.rides?.[date]?.to ?? a.rideTo ?? '',
      rideBack: a.rides?.[date]?.back ?? a.rideBack ?? '',
    }))
    .sort((x, y) => x.activity.time.localeCompare(y.activity.time))
}

/** "בן", "הסעה משותפת", "לבד"… – or null when nobody was set yet. */
export function rideLabel(state: AppState, ride: string): string | null {
  if (!ride) return null
  if (ride === RIDE_CARPOOL) return 'הסעה משותפת'
  if (ride === RIDE_SELF) return 'לבד / ברגל'
  if (ride === RIDE_TAXI) return '🚕 מונית (Gett)'
  if (ride.startsWith('d:')) {
    const d = state.drivers?.find((x) => driverRide(x.id) === ride)
    return d ? `${d.icon} ${d.name}` : null
  }
  return state.members.find((m) => m.id === ride)?.name ?? null
}

/** The kids' activities today that still need someone to drive there or back. */
export function missingRides(state: AppState, date: string): { occ: Occurrence; leg: 'to' | 'back' }[] {
  const kids = new Set(state.members.filter((m) => m.role !== 'parent').map((m) => m.id))
  const out: { occ: Occurrence; leg: 'to' | 'back' }[] = []
  for (const occ of dayActivities(state, date)) {
    if (occ.cancelled || !occ.activity.memberIds.some((id) => kids.has(id)) || occ.activity.noRide) continue
    if (!occ.rideTo) out.push({ occ, leg: 'to' })
    if (!occ.rideBack) out.push({ occ, leg: 'back' })
  }
  return out
}

/** The 7 days of the week that holds `date` (Sunday first). */
export function weekDays(date: string): string[] {
  const start = addDays(date, -parseDay(date).getDay())
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export const shortDate = (date: string) => `${Number(date.slice(8, 10))}.${Number(date.slice(5, 7))}`

export function dayTitle(date: string, today = dayKey()): string {
  if (date === today) return `היום · יום ${HE_DAY_NAMES[parseDay(date).getDay()]}`
  if (date === addDays(today, 1)) return `מחר · יום ${HE_DAY_NAMES[parseDay(date).getDay()]}`
  if (date === addDays(today, -1)) return `אתמול · יום ${HE_DAY_NAMES[parseDay(date).getDay()]}`
  return `יום ${HE_DAY_NAMES[parseDay(date).getDay()]} · ${shortDate(date)}`
}

/** "17:00–18:30", kept left-to-right inside Hebrew text (otherwise it shows as 18:30–17:00). */
export const timeRange = (a: { time?: string; end?: string }) => (a.time ? (a.end ? `\u2066${a.time}–${a.end}\u2069` : a.time) : '')

/** "כל היום", or the hours; a trip over several days also says until when. */
export function whenLabel(a: { time?: string; end?: string; date?: string; dateEnd?: string }): string {
  const range = a.date && a.dateEnd && a.dateEnd > a.date ? `\u2066${shortDate(a.date)}–${shortDate(a.dateEnd)}\u2069` : ''
  return [timeRange(a) || 'כל היום', range].filter(Boolean).join(' · ')
}
