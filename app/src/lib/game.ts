import type { AppState, Completion, Member, Reward, Task } from '../types'
import { coinsConverted } from './wallet'

// ---------- dates (local time, weeks start on Sunday as in Israel) ----------

export const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(key: string, days: number): string {
  const d = parseDay(key)
  d.setDate(d.getDate() + days)
  return dayKey(d)
}

export function weekStart(d = new Date()): string {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  s.setDate(s.getDate() - s.getDay())
  return dayKey(s)
}

/** Whole weeks since a fixed Sunday – used to rotate chores. */
export function weekIndex(d = new Date()): number {
  const epoch = new Date(2024, 0, 7) // a Sunday
  return Math.floor((parseDay(weekStart(d)).getTime() - epoch.getTime()) / (7 * 864e5))
}

export function daysUntil(key: string, today = dayKey()): number {
  return Math.round((parseDay(key).getTime() - parseDay(today).getTime()) / 864e5)
}

const HE_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
export const hebrewDay = (key: string) => `יום ${HE_DAYS[parseDay(key).getDay()]}`

// ---------- tasks ----------

export function periodKey(task: Task, d = new Date()): string {
  if (task.recurrence === 'daily') return dayKey(d)
  if (task.recurrence === 'weekly') return `W:${weekStart(d)}`
  return 'once'
}

export function rotationOwner(task: Task, d = new Date()): string | undefined {
  if (!task.assignees.length) return undefined
  return task.assignees[weekIndex(d) % task.assignees.length]
}

const live = (c: Completion) => c.status !== 'rejected'

/** The completion (pending/approved) for this task in the current period, if any. */
export function currentCompletion(state: AppState, task: Task, memberId?: string, d = new Date()) {
  const pk = periodKey(task, d)
  return state.completions.find(
    (c) => c.taskId === task.id && c.periodKey === pk && live(c) && (memberId === undefined || c.memberId === memberId),
  )
}

export interface TodayItem {
  task: Task
  done?: Completion
}

/** Daily tasks can be limited to some days of the week (e.g. pack the school bag Sun–Thu). */
export const activeOn = (task: Task, d = new Date()) =>
  task.recurrence !== 'daily' || !task.days?.length || task.days.includes(d.getDay())

const HE_DAY_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
export const DAY_LETTERS = HE_DAY_LETTERS
/** "א׳–ה׳" style label for a set of days; empty = every day. */
export function daysLabel(days?: number[]): string {
  if (!days?.length || days.length === 7) return ''
  const s = [...days].sort()
  const contiguous = s.every((d, i) => i === 0 || d === s[i - 1] + 1)
  return contiguous && s.length > 2 ? `${HE_DAY_LETTERS[s[0]]}–${HE_DAY_LETTERS[s[s.length - 1]]}` : s.map((d) => HE_DAY_LETTERS[d]).join(' ')
}

/** Tasks shown to a member right now, grouped by section. */
export function tasksFor(state: AppState, member: Member, d = new Date()) {
  const routine: TodayItem[] = []
  const chores: TodayItem[] = []
  const homework: TodayItem[] = []
  const bounties: TodayItem[] = []

  for (const task of state.tasks) {
    if (!task.active || !activeOn(task, d)) continue
    switch (task.kind) {
      case 'routine':
        if (task.assignees.includes(member.id)) routine.push({ task, done: currentCompletion(state, task, member.id, d) })
        break
      case 'rotation':
        if (rotationOwner(task, d) === member.id) chores.push({ task, done: currentCompletion(state, task, member.id, d) })
        break
      case 'oneoff':
        if (task.assignees.includes(member.id)) {
          const done = currentCompletion(state, task, member.id, d)
          if (!done || done.status === 'pending') chores.push({ task, done })
        }
        break
      case 'homework':
        if (task.assignees.includes(member.id)) {
          const done = currentCompletion(state, task, member.id, d)
          if (!done || done.status === 'pending' || done.createdAt > Date.now() - 864e5) homework.push({ task, done })
        }
        break
      case 'bounty': {
        const eligible = member.role !== 'parent' && (task.assignees.length === 0 || task.assignees.includes(member.id))
        const taken = currentCompletion(state, task, undefined, d)
        if (eligible && (!taken || taken.memberId === member.id) && taken?.status !== 'approved') bounties.push({ task, done: taken })
        break
      }
    }
  }
  homework.sort((a, b) => (a.task.dueDate ?? '').localeCompare(b.task.dueDate ?? ''))
  return { routine, chores, homework, bounties }
}

/** Points this child gets for the task (per-child override for age-adjusted tasks). */
export const taskPoints = (task: Task, memberId: string) => task.pointsFor?.[memberId] ?? task.points

/** Homework: full points when done by the due date, a smaller amount when late. Rewards the habit, not the grade. */
export function homeworkPoints(task: Task, today = dayKey()): number {
  if (!task.dueDate) return task.points
  return daysUntil(task.dueDate, today) >= 0 ? task.points : Math.ceil(task.points / 3)
}

// ---------- points, levels, coins ----------

const credits = (c: Completion, memberId: string) =>
  c.status === 'approved' && (c.memberId === memberId || c.partnerId === memberId)

export function xpOf(state: AppState, memberId: string, since = 0): number {
  return state.completions.reduce((s, c) => (credits(c, memberId) && c.createdAt >= since ? s + c.points : s), 0)
}

export function spentOf(state: AppState, memberId: string): number {
  return state.purchases.reduce((s, p) => (p.memberId === memberId ? s + p.cost : s), 0)
}

/** Coins = XP earned − rewards bought − coins converted to ₪. */
export const coinsOf = (state: AppState, memberId: string) =>
  xpOf(state, memberId) - spentOf(state, memberId) - coinsConverted(state, memberId)

export function pendingOf(state: AppState, memberId: string): number {
  return state.completions.reduce(
    (s, c) => (c.status === 'pending' && (c.memberId === memberId || c.partnerId === memberId) ? s + c.points : s),
    0,
  )
}

/** Level n needs 25·n·(n-1) XP in total: 0, 50, 150, 300, 500 … each level a bit longer than the last. */
export function levelInfo(xp: number) {
  let level = 1
  while (25 * (level + 1) * level <= xp) level++
  const base = 25 * level * (level - 1)
  const next = 25 * (level + 1) * level
  return { level, into: xp - base, span: next - base, progress: (xp - base) / (next - base) }
}

const KID_TITLES = ['מתחיל', 'עוזר', 'עוזר-על', 'גיבור הבית', 'אלוף', 'אגדה']
const TEEN_TITLES = ['Rookie', 'Pro', 'Expert', 'Elite', 'Master', 'Legend']
export function levelTitle(member: Member, level: number) {
  const list = member.role === 'kid' ? KID_TITLES : TEEN_TITLES
  return list[Math.min(list.length - 1, Math.floor((level - 1) / 2))]
}

/** Consecutive days (ending today, or yesterday if nothing yet today) with at least one completed task. */
export function streakOf(state: AppState, memberId: string, today = dayKey()): number {
  const days = new Set(
    state.completions
      .filter((c) => c.status !== 'rejected' && (c.memberId === memberId || c.partnerId === memberId))
      .map((c) => dayKey(new Date(c.createdAt))),
  )
  let cursor = days.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (days.has(cursor)) {
    streak++
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function goalProgress(state: AppState): number {
  const { since } = state.settings.goal
  return state.members
    .filter((m) => m.role !== 'parent')
    .reduce((s, m) => s + xpOf(state, m.id, since), 0)
}

/** Points earned this week vs last week – "compete with yourself". */
export function weekCompare(state: AppState, memberId: string) {
  const thisStart = parseDay(weekStart()).getTime()
  const lastStart = thisStart - 7 * 864e5
  let thisWeek = 0
  let lastWeek = 0
  for (const c of state.completions) {
    if (!credits(c, memberId)) continue
    if (c.createdAt >= thisStart) thisWeek += c.points
    else if (c.createdAt >= lastStart) lastWeek += c.points
  }
  return { thisWeek, lastWeek }
}

export function rewardsFor(state: AppState, member: Member): Reward[] {
  return state.rewards.filter((r) => r.roles.includes(member.role) && (!r.onlyFor || r.onlyFor.includes(member.id)))
}

export const children = (state: AppState) => state.members.filter((m) => m.role !== 'parent')
