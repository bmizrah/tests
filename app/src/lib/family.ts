import type { AppState } from '../types'
import { addDays, dayKey, goalProgress, parseDay, weekStart, xpOf } from './game'
import { dayActivities } from './schedule'
import { clockNow, clockDate } from './clock'

// ---------- the family tab: dates, announcements, the week together ----------

export interface UpcomingDate {
  id: string
  title: string
  icon: string
  /** Next time it happens: YYYY-MM-DD */
  date: string
  daysLeft: number
  /** For a birthday: the age they turn. */
  age?: number
  memberId?: string
}

/** "MM-DD" of a date given as MM-DD or YYYY-MM-DD. */
const monthDay = (d: string) => d.slice(-5)

function nextOccurrence(md: string, today: string): string {
  const year = Number(today.slice(0, 4))
  const thisYear = `${year}-${md}`
  return thisYear >= today ? thisYear : `${year + 1}-${md}`
}

const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 864e5)

/** Birthdays and the family's own dates, soonest first, within `within` days. */
export function upcomingDates(state: AppState, within = 60, today = dayKey()): UpcomingDate[] {
  const out: UpcomingDate[] = []
  for (const m of state.members) {
    if (!m.birthday) continue
    const date = nextOccurrence(monthDay(m.birthday), today)
    const born = m.birthday.length === 10 ? Number(m.birthday.slice(0, 4)) : m.birthYear
    out.push({ id: `b-${m.id}`, title: `יום ההולדת של ${m.name}`, icon: '🎂', date, daysLeft: daysBetween(today, date), age: born ? Number(date.slice(0, 4)) - born : undefined, memberId: m.id })
  }
  for (const d of state.dates ?? []) {
    const date = d.yearly ? nextOccurrence(monthDay(d.date), today) : d.date
    if (date < today) continue
    out.push({ id: d.id, title: d.title, icon: d.icon, date, daysLeft: daysBetween(today, date) })
  }
  return out.filter((d) => d.daysLeft <= within).sort((a, b) => a.daysLeft - b.daysLeft)
}

/** Dates that fall on one day (for the week board). */
export function datesOn(state: AppState, date: string): UpcomingDate[] {
  return upcomingDates(state, 400, date).filter((d) => d.daysLeft === 0)
}

export const daysLeftLabel = (n: number) => (n === 0 ? 'היום!' : n === 1 ? 'מחר' : `עוד ${n} ימים`)

/** Announcements that are still on. */
export function activeAnnouncements(state: AppState, now = clockNow()) {
  return (state.announcements ?? []).filter((a) => a.until >= now).sort((a, b) => b.at - a.at)
}

/** "This week together": what the family did this week, and what's coming next week. */
export function weekTogether(state: AppState, now = clockDate()) {
  const ws = weekStart(now)
  const start = parseDay(ws).getTime()
  const kids = state.members.filter((m) => m.role !== 'parent')
  const done = state.completions.filter((c) => c.status === 'approved' && c.createdAt >= start).length
  const coins = kids.reduce((s, m) => s + xpOf(state, m.id, start), 0)
  const kudos = (state.kudos ?? []).filter((k) => k.at >= start).length
  const nextWeek = Array.from({ length: 7 }, (_, i) => addDays(ws, 7 + i))
  const activities = nextWeek.reduce((s, d) => s + dayActivities(state, d).filter((o) => !o.cancelled).length, 0)
  const dates = upcomingDates(state, 14).filter((d) => d.date >= nextWeek[0] && d.date <= nextWeek[6])
  const goal = state.settings.goal
  return { done, coins, kudos, activities, dates, goalLeft: Math.max(0, goal.target - goalProgress(state)) }
}
