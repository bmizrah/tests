import type { AppState, Completion, Member, Reward, Task } from '../types'
import { coinsConverted } from './wallet'
import { clockNow, clockDate } from './clock'

// ---------- dates (local time, weeks start on Sunday as in Israel) ----------

export const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (d = clockDate()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(key: string, days: number): string {
  const d = parseDay(key)
  d.setDate(d.getDate() + days)
  return dayKey(d)
}

export function weekStart(d = clockDate()): string {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  s.setDate(s.getDate() - s.getDay())
  return dayKey(s)
}

/** Whole weeks since a fixed Sunday – used to rotate chores. */
export function weekIndex(d = clockDate()): number {
  const epoch = new Date(2024, 0, 7) // a Sunday
  return Math.floor((parseDay(weekStart(d)).getTime() - epoch.getTime()) / (7 * 864e5))
}

export function daysUntil(key: string, today = dayKey()): number {
  return Math.round((parseDay(key).getTime() - parseDay(today).getTime()) / 864e5)
}

const HE_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת']
export const hebrewDay = (key: string) => `יום ${HE_DAYS[parseDay(key).getDay()]}`

// ---------- tasks ----------

export function periodKey(task: Task, d = clockDate()): string {
  if (task.recurrence === 'daily') return dayKey(d)
  if (task.recurrence === 'weekly') return `W:${weekStart(d)}`
  return 'once'
}

/**
 * Who owns each rotation chore this week, balanced by what the chores are worth:
 * chores are handed out biggest first (a daily chore is worth its points × the days it shows up),
 * each to the child in its order – starting from this week's turn – who has the fewest
 * rotation coins so far this week. A chore already done (or waiting for approval) this
 * period stays with whoever did it.
 */
export function rotationOwners(state: AppState, d = clockDate()): Map<string, string> {
  const owners = new Map<string, string>()
  const load = new Map<string, number>()
  const week = weekIndex(d)
  const ws = weekStart(d)
  const worth = (t: Task, id: string) => taskPoints(t, id) * (t.recurrence === 'daily' ? (t.days?.length || 7) : 1)
  const maxWorth = (t: Task) => Math.max(...t.assignees.map((id) => worth(t, id)))
  const rotations = state.tasks
    .filter((t) => t.active && !t.hidden && t.kind === 'rotation' && t.assignees.length)
    .sort((a, b) => maxWorth(b) - maxWorth(a))
  for (const task of rotations) {
    const n = task.assignees.length
    let owner = currentCompletion(state, task, undefined, d)?.memberId
    if (!owner) {
      let best = Infinity
      for (let i = 0; i < n; i++) {
        const id = task.assignees[(week + i) % n]
        const l = load.get(id) ?? 0
        if (l < best) { best = l; owner = id }
      }
    }
    owners.set(task.id, owner!)
    load.set(owner!, (load.get(owner!) ?? 0) + worth(task, owner!))
  }
  // A parent's swap for this week moves only that chore (unless someone already did it).
  for (const task of rotations) {
    const forced = task.weekOwner?.[ws]
    if (forced && task.assignees.includes(forced) && !currentCompletion(state, task, undefined, d)) owners.set(task.id, forced)
  }
  return owners
}

export function rotationOwner(state: AppState, task: Task, d = clockDate()): string | undefined {
  return rotationOwners(state, d).get(task.id)
}

const live = (c: Completion) => c.status !== 'rejected'

/** The completion (pending/approved) for this task in the current period, if any. */
export function currentCompletion(state: AppState, task: Task, memberId?: string, d = clockDate()) {
  const pk = periodKey(task, d)
  return state.completions.find(
    (c) => c.taskId === task.id && c.periodKey === pk && live(c) && (memberId === undefined || c.memberId === memberId),
  )
}

/** Needs a parent's OK before the coins count – also homework a child added for themselves (decision 27). */
export const needsOk = (t: Task, memberId?: string) => t.needsApproval || (t.kind === 'homework' && !!t.createdBy && t.createdBy === memberId)

export interface TodayItem {
  task: Task
  done?: Completion
}

/** Tasks shown to a member right now, grouped by section. */
export function tasksFor(state: AppState, member: Member, d = clockDate()) {
  const routine: TodayItem[] = []
  const chores: TodayItem[] = []
  const homework: TodayItem[] = []
  const bounties: TodayItem[] = []
  const owners = rotationOwners(state, d)

  for (const task of state.tasks) {
    if (!task.active || task.hidden) continue
    if (task.kind !== 'homework' && !onDay(task, d)) continue
    switch (task.kind) {
      case 'routine':
        if (task.assignees.includes(member.id)) routine.push({ task, done: currentCompletion(state, task, member.id, d) })
        break
      case 'rotation':
        if (owners.get(task.id) === member.id) chores.push({ task, done: currentCompletion(state, task, member.id, d) })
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
          if (!done || done.status === 'pending' || done.createdAt > clockNow() - 864e5) homework.push({ task, done })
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

export const HE_DAY_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']

/** Does the task show up on this weekday? (no days set = every day) */
export const onDay = (task: Task, d = clockDate()) => !task.days?.length || task.days.includes(d.getDay())

/** "א׳ ד׳" – or '' when it's every day. */
export const daysLabel = (task: Task) => (task.days?.length && task.days.length < 7 ? [...task.days].sort().map((x) => HE_DAY_LETTERS[x]).join(' ') : '')

/**
 * What a child can earn this week from their own tasks (not counting open "first one takes it" tasks):
 * daily tasks × the days they show up, weekly and one-off tasks once.
 */
export function weekPotential(state: AppState, member: Member, d = clockDate()) {
  const owners = rotationOwners(state, d)
  let total = 0
  const items: { task: Task; perWeek: number; times: number }[] = []
  for (const task of state.tasks) {
    if (!task.active || task.hidden) continue
    const mine = task.kind === 'rotation' ? owners.get(task.id) === member.id
      : (task.kind === 'routine' || task.kind === 'oneoff') && task.assignees.includes(member.id)
    if (!mine) continue
    if (task.kind === 'oneoff' && currentCompletion(state, task, member.id, d)?.status === 'approved') continue
    const times = task.recurrence === 'daily' ? (task.days?.length || 7) : 1
    const perWeek = taskPoints(task, member.id) * times
    total += perWeek
    items.push({ task, perWeek, times })
  }
  return { total, items }
}

/** Homework every child on it finished (and a parent approved, when needed) – parents no longer need to see it. */
export const homeworkFinished = (state: AppState, task: Task) =>
  task.kind === 'homework' && task.assignees.length > 0 &&
  task.assignees.every((id) => { const c = currentCompletion(state, task, id); return !!c && c.status !== 'pending' })

/** Homework whose due date passed and that the child hasn't marked as done. */
export function overdueHomework(state: AppState, today = dayKey()) {
  const out: { task: Task; memberId: string; days: number }[] = []
  for (const task of state.tasks) {
    if (!task.active || task.kind !== 'homework' || !task.dueDate || task.dueDate >= today) continue
    for (const memberId of task.assignees) {
      if (!currentCompletion(state, task, memberId)) out.push({ task, memberId, days: -daysUntil(task.dueDate, today) })
    }
  }
  return out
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
/** Days with something done (or waiting for approval). */
const activeDays = (state: AppState, memberId: string) => new Set(
  state.completions
    .filter((c) => c.status !== 'rejected' && (c.memberId === memberId || c.partnerId === memberId))
    .map((c) => dayKey(new Date(c.createdAt))),
)

/**
 * 🔥 The streak, with a 🛡️ shield: one missed day per week (Sunday–Saturday) doesn't break it
 * (the missed day isn't counted, it just keeps the streak alive). Also tells whether this week's shield is still free.
 */
export function streakInfo(state: AppState, memberId: string, today = dayKey()) {
  const days = activeDays(state, memberId)
  const used = new Set<string>()
  let cursor = days.has(today) ? today : addDays(today, -1)
  let streak = 0
  for (let guard = 0; guard < 4000; guard++) {
    if (days.has(cursor)) { streak++; cursor = addDays(cursor, -1); continue }
    const wk = weekStart(parseDay(cursor))
    const before = addDays(cursor, -1)
    // (also right at the start: missed yesterday, today not done yet – the shield already covers yesterday)
    if ((streak > 0 || cursor === addDays(today, -1)) && !used.has(wk) && days.has(before)) { used.add(wk); cursor = before; continue }
    break
  }
  return { streak, shieldFree: !used.has(weekStart(parseDay(today))) }
}

export const streakOf = (state: AppState, memberId: string, today = dayKey()) => streakInfo(state, memberId, today).streak

/** The longest streak ever (with shields) – for badges. */
export function bestStreak(state: AppState, memberId: string): number {
  const days = [...activeDays(state, memberId)].sort()
  let best = 0
  for (const d of days) {
    if (days.includes(addDays(d, 1))) continue // only measure from the end of each run
    best = Math.max(best, streakOf(state, memberId, d))
  }
  return best
}

/** 📊 A child's week (Sunday until now): what they did, coins earned, compared to last week. */
export function weekSummary(state: AppState, memberId: string, d = clockDate()) {
  const start = parseDay(weekStart(d)).getTime()
  const lastStart = start - 7 * 864e5
  let done = 0, coins = 0, lastCoins = 0, waiting = 0
  for (const c of state.completions) {
    if (c.memberId !== memberId && c.partnerId !== memberId) continue
    if (c.createdAt >= start) {
      if (c.status === 'approved') { done++; coins += c.points } else if (c.status === 'pending') { done++; waiting += c.points }
    } else if (c.createdAt >= lastStart && c.status === 'approved') lastCoins += c.points
  }
  return { done, coins, waiting, lastCoins, ...streakInfo(state, memberId, dayKey(d)) }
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
