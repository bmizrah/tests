/**
 * The family's rules for changing state. Pure and shared:
 * the browser applies an action immediately (snappy UI), the server applies the
 * same action authoritatively, saves it, and broadcasts the result to every device.
 */
import { addDays, coinsOf, currentCompletion, dayKey, homeworkPoints, needsOk, periodKey, rewardsFor, rotationOwners, taskPoints, tasksFor, turnKey, weekStart } from '../lib/game'
import { indexAt } from '../lib/market'
import { PHOTO_ID } from '../lib/photoId'
import { DATE, TIME } from '../lib/schedule'
import {
  addMonths, allowancePaid, convertedInMonth, monthKey, depositValue, giftFor, round2, savingsInvested, unitsHeld, advanceLimit, walletBalance,
} from '../lib/wallet'
import { createSeed, defaultWallet } from '../seed'
import { GAME_IDS, TEXT_MOVES, matchOutcome, myIndex, turnOf } from '../games/matches'
import { validFleet } from '../games/ships'
import { validCode } from '../games/bulls'
import { cleanWord } from '../games/word'
import type { Activity, AppState, Match, Reminder, Completion, FamilyGoal, LedgerEntry, Reward, ShoppingItem, Task, WalletSettings } from '../types'
import { clockNow, syncClock } from '../lib/clock'

export const MENTOR_POINTS = 25
/** The sibling who was helped gets less than the one who helped (parents' decision). */
export const MENTOR_PARTNER_POINTS = 15
export const STUDY_SESSION_POINTS = 20

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, '').slice(0, 12)

export type NewShoppingItem = Pick<ShoppingItem, 'name' | 'code' | 'price' | 'unit'> & { qty?: number }

export type Action =
  | { type: 'complete'; taskId: string; memberId: string; photo?: string }
  | { type: 'undo'; completionId: string }
  | { type: 'mentor'; teenId: string; kidId: string; note: string }
  | { type: 'review'; completionId: string; approve: boolean; note?: string; bonus?: number; by?: string }
  /** A parent records a mentoring session the children didn't send themselves – approved at once. */
  | { type: 'mentorGrant'; teenId: string; kidId: string; note: string; by?: string }
  | { type: 'addTask'; task: Omit<Task, 'id' | 'active' | 'createdAt'> }
  | { type: 'archiveTask'; taskId: string }
  | { type: 'addTest'; memberId: string; subject: string; date: string }
  /** A child fixes homework they added: what to do / until when, or deletes it (with all prep sessions of the same test). */
  | { type: 'swapAsk'; from: string; to: string; taskId: string; backTaskId?: string }
  | { type: 'swapAnswer'; id: string; memberId: string; accept: boolean }
  | { type: 'swapCancel'; id: string; memberId: string }
  | { type: 'editHomework'; taskId: string; memberId: string; title?: string; dueDate?: string; remove?: 'one' | 'test' }
  | { type: 'buy'; rewardId: string; memberId: string }
  | { type: 'grant'; purchaseId: string }
  | { type: 'cancelPurchase'; purchaseId: string }
  | { type: 'setGoal'; goal: Omit<FamilyGoal, 'since'>; reset: boolean }
  | { type: 'reset' }
  | { type: 'shopAdd'; item: NewShoppingItem; memberId: string; ranOut?: boolean }
  | { type: 'shopApprove'; id: string }
  | { type: 'basketToggle'; item: NewShoppingItem }
  | { type: 'shopQty'; id: string; qty: number }
  | { type: 'shopRemove'; id: string }
  | { type: 'shopToggleCart'; id: string }
  | { type: 'shopCheckout'; memberId: string }
  // editing (parents)
  | { type: 'updateTask'; taskId: string; patch: Partial<Omit<Task, 'id' | 'createdAt' | 'createdBy'>> }
  | { type: 'addTasks'; tasks: Omit<Task, 'id' | 'active' | 'createdAt'>[] }
  | { type: 'upsertReward'; reward: Omit<Reward, 'id'> & { id?: string } }
  | { type: 'removeReward'; rewardId: string }
  | { type: 'setSettings'; currencyName?: string; wallet?: WalletSettings }
  // wallet & savings
  | { type: 'payAllowance'; month: string; by: string }
  | { type: 'payout'; memberId: string; amount: number; note?: string; by: string }
  | { type: 'convertCoins'; memberId: string; coins: number }
  | { type: 'deposit'; memberId: string; amount: number }
  | { type: 'depositWithdraw'; depositId: string; amount: number }
  | { type: 'setSavingsGoal'; memberId: string; name: string; amount: number }
  | { type: 'adjust'; memberId: string; amount: number; note: string; by: string }
  | { type: 'requestMoney'; memberId: string; amount: number; reason: string }
  | { type: 'resolveMoneyRequest'; id: string; pay: boolean; by: string }
  | { type: 'giveExtra'; memberId: string; amount: number; note: string; by: string }
  | { type: 'removeExtra'; id: string }
  // family tab
  | { type: 'announce'; text: string; icon: string; days: number; by: string }
  | { type: 'removeAnnouncement'; id: string }
  | { type: 'announceSeen'; id: string; memberId: string }
  | { type: 'sendKudos'; from: string; to: string; text: string }
  | { type: 'kudosSeen'; id: string }
  | { type: 'setProfile'; memberId: string; emoji?: string; color?: string }
  | { type: 'setMember'; memberId: string; name?: string; birthday?: string }
  | { type: 'saveDate'; title: string; icon: string; date: string; yearly: boolean }
  | { type: 'removeDate'; id: string }
  | { type: 'goalReached' }
  // family board (📅)
  | { type: 'saveActivity'; activity: Partial<Activity> }
  | { type: 'removeActivity'; id: string }
  | { type: 'skipActivity'; id: string; date: string; skip: boolean }
  | { type: 'setRide'; id: string; date: string; leg: 'to' | 'back'; who: string }
  | { type: 'saveDriver'; name: string; icon: string }
  | { type: 'removeDriver'; id: string }
  // reminders
  | { type: 'nudge'; memberId: string; text: string; by: string }
  | { type: 'nudgeSeen'; id: string }
  | { type: 'saveReminder'; reminder: Partial<Reminder>; by: string }
  | { type: 'removeReminder'; id: string }
  | { type: 'reminderCheck'; id: string; memberId: string; item: string; on: boolean }
  | { type: 'reminderDone'; id: string; memberId: string; done: boolean }
  // 📱 games between phones
  | { type: 'matchInvite'; from: string; to: string; game: Match['game']; fromFirst: boolean; rules?: Match['rules']; level?: Match['level'] }
  | { type: 'matchAnswer'; id: string; memberId: string; accept: boolean }
  | { type: 'matchMove'; id: string; memberId: string; move: number | string }
  | { type: 'matchLeave'; id: string; memberId: string }
  | { type: 'matchSetup'; id: string; memberId: string; fleet?: unknown; secret?: unknown }
  | { type: 'matchRematch'; id: string; memberId: string }
  // testing
  | { type: 'resetActivity' }
  | { type: 'timeTravel'; days: number }

/** Actions only a parent (signed in with a PIN) may perform. */
export const PARENT_ONLY: ReadonlySet<Action['type']> = new Set([
  'review', 'mentorGrant', 'archiveTask', 'grant', 'cancelPurchase', 'setGoal', 'reset', 'shopToggleCart', 'shopCheckout', 'shopApprove', 'basketToggle',
  'updateTask', 'addTasks', 'upsertReward', 'removeReward', 'setSettings', 'payAllowance', 'payout',
  'resetActivity', 'timeTravel', 'nudge', 'adjust', 'resolveMoneyRequest', 'giveExtra', 'removeExtra',
  'saveActivity', 'removeActivity', 'skipActivity', 'setRide', 'saveDriver', 'removeDriver',
  'announce', 'removeAnnouncement', 'setMember', 'saveDate', 'removeDate', 'goalReached',
  'saveReminder', 'removeReminder',
])

/** Every action type – the server rejects anything else. */
export const ACTION_TYPES: ReadonlySet<Action['type']> = new Set<Action['type']>([
  'complete', 'undo', 'mentor', 'mentorGrant', 'review', 'addTask', 'archiveTask', 'addTest', 'editHomework', 'swapAsk', 'swapAnswer', 'swapCancel', 'buy', 'grant', 'cancelPurchase',
  'setGoal', 'reset', 'shopAdd', 'shopQty', 'shopRemove', 'shopToggleCart', 'shopCheckout', 'shopApprove', 'basketToggle',
  'updateTask', 'addTasks', 'upsertReward', 'removeReward', 'setSettings',
  'payAllowance', 'payout', 'convertCoins', 'deposit', 'depositWithdraw', 'setSavingsGoal', 'nudge', 'nudgeSeen', 'adjust', 'requestMoney', 'resolveMoneyRequest', 'giveExtra', 'removeExtra', 'saveActivity', 'removeActivity', 'skipActivity', 'setRide', 'saveDriver', 'removeDriver', 'announce', 'removeAnnouncement', 'announceSeen', 'sendKudos', 'kudosSeen', 'setProfile', 'setMember', 'saveDate', 'removeDate', 'goalReached',
  'saveReminder', 'removeReminder', 'reminderCheck', 'reminderDone',
  'matchInvite', 'matchAnswer', 'matchMove', 'matchLeave', 'matchSetup', 'matchRematch',
  'resetActivity', 'timeTravel',
])

const money = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? round2(n) : 0)

const entry = (e: Omit<LedgerEntry, 'id' | 'at'>): LedgerEntry => ({ ...e, id: uid(), at: clockNow() })

/**
 * The child an action is done as – the server checks it against the child the device signed in as
 * (only for children with a code). Shared things (shopping quantities, rides…) have no actor.
 */
export function actorOf(state: AppState, a: Action): string | undefined {
  switch (a.type) {
    case 'complete': case 'addTest': case 'swapAnswer': case 'swapCancel': case 'editHomework': case 'buy': case 'shopAdd':
    case 'convertCoins': case 'deposit': case 'setSavingsGoal': case 'requestMoney': case 'announceSeen': case 'setProfile':
    case 'reminderCheck': case 'reminderDone': case 'matchAnswer': case 'matchMove': case 'matchLeave': case 'matchSetup': case 'matchRematch':
      return a.memberId
    case 'mentor': return a.teenId
    case 'swapAsk': case 'sendKudos': case 'matchInvite': return a.from
    case 'addTask': return a.task.createdBy
    case 'undo': return state.completions.find((c) => c.id === a.completionId)?.memberId
    case 'depositWithdraw': return state.deposits.find((d) => d.id === a.depositId)?.memberId
    default: return undefined
  }
}

/** addTask is parent-only, except a child adding their own homework. */
export function requiresParent(a: Action): boolean {
  if (a.type === 'addTask') return !(a.task.kind === 'homework' && a.task.assignees.length === 1 && a.task.assignees[0] === a.task.createdBy)
  return PARENT_ONLY.has(a.type)
}

/** Bring older saved states up to the current shape. */
export function migrate(s: AppState): AppState {
  return {
    ...s,
    shopping: s.shopping ?? { items: [], orders: [] },
    ledger: s.ledger ?? [],
    deposits: s.deposits ?? [],
    settings: { ...s.settings, wallet: walletWithDefaults(s.settings.wallet) },
  }
}

function cleanRide(state: AppState, who: unknown): string {
  if (who === 'carpool' || who === 'self' || who === 'taxi') return who
  if (typeof who === 'string' && who.startsWith('d:') && state.drivers?.some((d) => `d:${d.id}` === who)) return who
  return typeof who === 'string' && state.members.some((m) => m.id === who && m.role === 'parent') ? who : ''
}

/** A board item as the parents typed it, checked and trimmed – or null if it can't be saved. */
function cleanActivity(state: AppState, x: Partial<Activity> | undefined): Activity | null {
  if (!x || typeof x !== 'object') return null
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const title = str(x.title, 60)
  const time = str(x.time, 5)
  const memberIds = Array.isArray(x.memberIds) ? x.memberIds.filter((id) => state.members.some((m) => m.id === id)) : []
  const date = typeof x.date === 'string' && DATE.test(x.date) ? x.date : undefined
  const days = Array.isArray(x.days) ? [...new Set(x.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : []
  if (!title || (time && !TIME.test(time)) || !memberIds.length || (!date && !days.length)) return null
  const dateEnd = date && typeof x.dateEnd === 'string' && DATE.test(x.dateEnd) && x.dateEnd > date ? x.dateEnd : undefined
  const end = str(x.end, 5)
  const day = (v: unknown) => (typeof v === 'string' && DATE.test(v) ? v : undefined)
  return {
    id: typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : uid(),
    title,
    icon: str(x.icon, 8) || '📅',
    memberIds,
    days: date ? [] : days,
    date,
    dateEnd,
    time,
    end: time && TIME.test(end) && end > time ? end : undefined,
    place: str(x.place, 60) || undefined,
    rideTo: x.noRide ? undefined : cleanRide(state, x.rideTo) || undefined,
    rideBack: x.noRide ? undefined : cleanRide(state, x.rideBack) || undefined,
    noRide: x.noRide ? true : undefined,
    bring: Array.isArray(x.bring) ? x.bring.map((b) => str(b, 30)).filter(Boolean).slice(0, 10) : undefined,
    note: str(x.note, 120) || undefined,
    from: date ? undefined : day(x.from),
    until: date ? undefined : day(x.until),
    createdAt: clockNow(),
  }
}

/** Older saved settings had interest fields instead of dad's gift cap. */
function walletWithDefaults(w: WalletSettings | undefined): WalletSettings {
  const d = defaultWallet()
  if (!w) return d
  const { annualRate: _r, doubleAtEnd: _d, ...rest } = w as WalletSettings & { annualRate?: number; doubleAtEnd?: boolean }
  void _r; void _d
  return { ...rest, giftCap: rest.giftCap ?? d.giftCap }
}

/** Add a game, keeping what's still going and finished games for 3 days. */
function addMatch(all: Match[] | undefined, x: Match): Match[] {
  const keep = (all ?? []).filter((m) => m.status === 'playing' ? m.updatedAt > clockNow() - 30 * 864e5
    : m.status === 'invited' ? m.at > clockNow() - 2 * 864e5 : m.updatedAt > clockNow() - 3 * 864e5)
  return [...keep, x].slice(-40)
}

/**
 * Why a child's "done" would change nothing – shown on their phone instead of a silent "sent" (decision 50).
 * null = it will be accepted.
 */
export function completeProblem(state: AppState, a: Extract<Action, { type: 'complete' }>): string | null {
  const task = state.tasks.find((t) => t.id === a.taskId)
  const member = state.members.find((m) => m.id === a.memberId)
  if (!task || !member || !task.active) return 'המשימה הזאת כבר לא קיימת'
  const mine = tasksFor(state, member)
  if (![...mine.routine, ...mine.chores, ...mine.homework, ...mine.bounties].some((i) => i.task.id === task.id))
    return task.kind === 'rotation' ? 'התור של המשימה הזאת עבר למישהו אחר – הרשימה התעדכנה' : 'המשימה הזאת כבר לא ברשימה שלך היום'
  const pk = periodKey(task)
  if (state.completions.some((c) => c.taskId === task.id && c.periodKey === pk && c.status !== 'rejected' && (task.kind === 'bounty' || c.memberId === a.memberId)))
    return task.kind === 'bounty' ? 'מישהו אחר כבר לקח את המשימה הזאת' : 'המשימה הזאת כבר סומנה'
  if (task.needsPhoto && task.needsApproval && !(typeof a.photo === 'string' && PHOTO_ID.test(a.photo))) return 'צריך לצרף תמונה – נסו שוב'
  return null
}

export function reducer(state: AppState, a: Action): AppState {
  syncClock(state)
  switch (a.type) {
    case 'complete': {
      const task = state.tasks.find((t) => t.id === a.taskId)
      const member = state.members.find((m) => m.id === a.memberId)
      if (!task || !member) return state
      // Only a task this child actually has now (active, shown, today, theirs / their turn) – not from a phone showing an old list.
      const mine = tasksFor(state, member)
      if (![...mine.routine, ...mine.chores, ...mine.homework, ...mine.bounties].some((i) => i.task.id === task.id)) return state
      const pk = periodKey(task)
      const taken = state.completions.some(
        (c) => c.taskId === task.id && c.periodKey === pk && c.status !== 'rejected' &&
          (task.kind === 'bounty' || c.memberId === a.memberId),
      )
      if (taken) return state
      const photo = typeof a.photo === 'string' && PHOTO_ID.test(a.photo) ? a.photo : undefined
      if (task.needsPhoto && task.needsApproval && !photo) return state
      const c: Completion = {
        id: uid(),
        taskId: task.id,
        title: task.title,
        memberId: a.memberId,
        periodKey: pk,
        points: task.kind === 'homework' ? homeworkPoints(task) : taskPoints(task, a.memberId),
        status: needsOk(task, a.memberId) ? 'pending' : 'approved',
        createdAt: clockNow(),
        ...(photo ? { photo } : {}),
      }
      return { ...state, completions: [...state.completions, c] }
    }
    case 'undo': {
      // Taking back a tick: while it waits for approval, or the same day for a task without approval –
      // never after a parent reviewed it, and not when the coins were already spent.
      const c = state.completions.find((x) => x.id === a.completionId)
      if (!c) return state
      const ok = c.status === 'pending' || (c.status === 'approved' && !c.reviewedAt && dayKey(new Date(c.createdAt)) === dayKey())
      if (!ok) return state
      const next = { ...state, completions: state.completions.filter((x) => x.id !== c.id) }
      if (c.status === 'approved' && [c.memberId, c.partnerId].some((id) => id && coinsOf(next, id) < 0)) return state
      return next
    }
    case 'mentor': {
      const c: Completion = {
        id: uid(),
        taskId: 'mentor',
        title: a.note ? `שעת מנטור: ${a.note}` : 'שעת מנטור',
        memberId: a.teenId,
        partnerId: a.kidId,
        periodKey: dayKey(),
        points: MENTOR_POINTS,
        partnerPoints: MENTOR_PARTNER_POINTS,
        status: 'pending',
        createdAt: clockNow(),
      }
      return { ...state, completions: [...state.completions, c] }
    }
    case 'review': {
      // Optional: a note for the child (why it came back / well done) and, on approval, a bonus on top.
      const note = typeof a.note === 'string' && a.note.trim() ? a.note.trim().slice(0, 100) : undefined
      const bonus = a.approve && typeof a.bonus === 'number' && a.bonus > 0 ? Math.min(100, Math.floor(a.bonus)) : 0
      return {
        ...state,
        // A parent can also change their mind about something sent back (rejected → approved), from the history.
        completions: state.completions.map((c) => (c.id === a.completionId && (c.status === 'pending' || (a.approve && c.status === 'rejected'))
          ? { ...c, status: a.approve ? 'approved' : 'rejected', points: c.points + bonus, note: note ?? (c.status === 'rejected' ? undefined : c.note), bonus: bonus || undefined, reviewedAt: clockNow(), reviewedBy: a.by || undefined }
          : c)),
      }
    }
    case 'mentorGrant': {
      const ids = new Set(state.members.filter((m) => m.role !== 'parent').map((m) => m.id))
      if (!ids.has(a.teenId) || !ids.has(a.kidId) || a.teenId === a.kidId) return state
      const note = typeof a.note === 'string' ? a.note.trim().slice(0, 80) : ''
      const c: Completion = {
        id: uid(),
        taskId: 'mentor',
        title: note ? `שעת מנטור: ${note}` : 'שעת מנטור',
        memberId: a.teenId,
        partnerId: a.kidId,
        periodKey: dayKey(),
        points: MENTOR_POINTS,
        partnerPoints: MENTOR_PARTNER_POINTS,
        status: 'approved',
        createdAt: clockNow(),
        reviewedAt: clockNow(),
        reviewedBy: a.by || undefined,
      }
      return { ...state, completions: [...state.completions, c] }
    }
    case 'addTask':
      return { ...state, tasks: [...state.tasks, { ...a.task, id: uid(), active: true, createdAt: clockNow() }] }
    case 'archiveTask':
      return { ...state, tasks: state.tasks.map((t) => (t.id === a.taskId ? { ...t, active: false } : t)) }
    case 'addTest': {
      // Split preparation into up to 3 sessions on the days before the test.
      const today = dayKey()
      const sessions = [3, 2, 1].map((d) => addDays(a.date, -d)).filter((d) => d >= today)
      const total = sessions.length
      const tasks: Task[] = sessions.map((due, i) => ({
        id: uid(),
        title: `הכנה למבחן ב${a.subject} (${i + 1}/${total})`,
        icon: '📖',
        points: STUDY_SESSION_POINTS,
        kind: 'homework',
        recurrence: 'once',
        assignees: [a.memberId],
        needsApproval: true,
        dueDate: due,
        active: true,
        createdBy: a.memberId,
        createdAt: clockNow(),
      }))
      return { ...state, tasks: [...state.tasks, ...tasks] }
    }
    case 'swapAsk': {
      // A child asks a sibling to take their rotation chore this week – optionally taking one of the sibling's in return.
      const owners = rotationOwners(state)
      const t = state.tasks.find((x) => x.id === a.taskId)
      const back = a.backTaskId ? state.tasks.find((x) => x.id === a.backTaskId) : undefined
      const kid = (id: string) => state.members.some((m) => m.id === id && m.role !== 'parent')
      if (!t || t.kind !== 'rotation' || owners.get(t.id) !== a.from || !kid(a.from) || !kid(a.to) || a.from === a.to || !t.assignees.includes(a.to)) return state
      if (currentCompletion(state, t)) return state
      // The turn: today for chores that change hands every day, this week for the rest.
      const week = turnKey(t)
      if (a.backTaskId && (!back || back.kind !== 'rotation' || owners.get(back.id) !== a.to || !back.assignees.includes(a.from) || currentCompletion(state, back))) return state
      const open = (state.swaps ?? []).some((x) => x.status === 'open' && x.week === week && (x.taskId === t.id || x.backTaskId === t.id))
      if (open) return state
      const req = { id: uid(), week, from: a.from, to: a.to, taskId: t.id, backTaskId: back?.id, status: 'open' as const, at: clockNow() }
      return { ...state, swaps: [...(state.swaps ?? []).filter((x) => x.week >= addDays(week, -28)), req] }
    }
    case 'swapAnswer': {
      const r = (state.swaps ?? []).find((x) => x.id === a.id)
      if (!r || r.status !== 'open' || r.to !== a.memberId) return state
      const mark = (status: 'accepted' | 'declined') => (state.swaps ?? []).map((x) => (x.id === r.id ? { ...x, status, answeredAt: clockNow() } : x))
      if (!a.accept) return { ...state, swaps: mark('declined') }
      // Still as it was? (a new week, someone already did it, a parent moved it…) – then it can't happen.
      const owners = rotationOwners(state)
      const t = state.tasks.find((x) => x.id === r.taskId)
      const back = r.backTaskId ? state.tasks.find((x) => x.id === r.backTaskId) : undefined
      const still = !!t && r.week === turnKey(t) && owners.get(t.id) === r.from && !currentCompletion(state, t) &&
        (!r.backTaskId || (back && owners.get(back.id) === r.to && !currentCompletion(state, back)))
      if (!still) return { ...state, swaps: (state.swaps ?? []).map((x) => (x.id === r.id ? { ...x, status: 'cancelled' as const, answeredAt: clockNow() } : x)) }
      const setOwner = (id: string, who: string) => (x: Task) => (x.id === id ? { ...x, weekOwner: { ...Object.fromEntries(Object.entries(x.weekOwner ?? {}).filter(([w]) => w >= weekStart())), [turnKey(x)]: who } } : x)
      let tasks = state.tasks.map(setOwner(r.taskId, r.to))
      if (r.backTaskId) tasks = tasks.map(setOwner(r.backTaskId, r.from))
      return { ...state, tasks, swaps: mark('accepted') }
    }
    case 'swapCancel': {
      const r = (state.swaps ?? []).find((x) => x.id === a.id)
      if (!r || r.status !== 'open' || r.from !== a.memberId) return state
      return { ...state, swaps: (state.swaps ?? []).map((x) => (x.id === r.id ? { ...x, status: 'cancelled' as const, answeredAt: clockNow() } : x)) }
    }
    case 'editHomework': {
      const t = state.tasks.find((x) => x.id === a.taskId)
      // Only homework the child added for themselves, and not after a parent approved it.
      if (!t || !t.active || t.kind !== 'homework' || t.createdBy !== a.memberId || t.assignees.length !== 1 || t.assignees[0] !== a.memberId) return state
      const doneIds = new Set(state.completions.filter((c) => c.status !== 'rejected').map((c) => c.taskId))
      if (a.remove) {
        // Deleting doesn't take back points already earned – so a finished one can't be deleted (no add / finish / delete loop).
        const prep = /^הכנה למבחן ב(.+) \(\d+\/\d+\)$/
        const subject = t.title.match(prep)?.[1]
        const ids = new Set(a.remove === 'test' && subject
          ? state.tasks.filter((x) => x.active && x.createdBy === a.memberId && x.createdAt === t.createdAt && x.title.match(prep)?.[1] === subject).map((x) => x.id)
          : [t.id])
        return { ...state, tasks: state.tasks.map((x) => (ids.has(x.id) && !doneIds.has(x.id) ? { ...x, active: false } : x)) }
      }
      const title = String(a.title ?? t.title).trim().slice(0, 120)
      const dueDate = a.dueDate && DATE.test(a.dueDate) ? a.dueDate : t.dueDate
      if (!title) return state
      return { ...state, tasks: state.tasks.map((x) => (x.id === t.id ? { ...x, title, dueDate } : x)) }
    }
    case 'buy': {
      const member = state.members.find((m) => m.id === a.memberId)
      const r = member && rewardsFor(state, member).find((x) => x.id === a.rewardId)
      // Enough coins, checked here too (a double tap or two phones at once could otherwise go below zero).
      if (!member || !r || coinsOf(state, member.id) < r.cost) return state
      return {
        ...state,
        purchases: [
          ...state.purchases,
          { id: uid(), rewardId: r.id, title: r.title, memberId: a.memberId, cost: r.cost, status: 'requested', createdAt: clockNow() },
        ],
      }
    }
    case 'grant':
      return { ...state, purchases: state.purchases.map((p) => (p.id === a.purchaseId ? { ...p, status: 'granted' } : p)) }
    case 'cancelPurchase':
      return { ...state, purchases: state.purchases.filter((p) => p.id !== a.purchaseId) }
    case 'setGoal':
      return {
        ...state,
        settings: { ...state.settings, goal: { ...a.goal, since: a.reset ? clockNow() : state.settings.goal.since } },
      }
    case 'reset':
      // Keep the test-mode flag so a reset inside test mode can still be undone.
      return { ...createSeed(), sandbox: state.sandbox }

    // ---------- shopping ----------
    case 'shopAdd': {
      const name = a.item.name.trim()
      if (!name) return state
      const items = state.shopping.items
      // Same product (or same free-text name) already on the list → just add to the quantity.
      const same = items.find((i) => (a.item.code ? i.code === a.item.code : !i.code && i.name === name))
      const qty = Math.max(1, a.item.qty ?? 1)
      // A child's addition is a request (a parent approves it) – unless it's "it ran out" on something we always buy.
      const child = state.members.find((m) => m.id === a.memberId)?.role !== 'parent'
      const ranOut = child && !!a.ranOut
      const pending = child && !ranOut
      const next = same
        ? items.map((i) => (i === same ? { ...i, qty: i.qty + qty, pending: same.pending && pending ? true : undefined } : i))
        : [...items, {
            id: uid(), name, code: a.item.code, price: a.item.price, unit: a.item.unit, qty, addedBy: a.memberId, addedAt: clockNow(), inCart: false,
            ...(pending ? { pending: true } : {}), ...(ranOut ? { ranOut: true } : {}),
          }]
      return { ...state, shopping: { ...state.shopping, items: next } }
    }
    case 'shopApprove':
      return { ...state, shopping: { ...state.shopping, items: state.shopping.items.map((i) => (i.id === a.id ? { ...i, pending: undefined } : i)) } }
    case 'basketToggle': {
      const basket = state.shopping.basket ?? []
      const key = (x: { code?: string; name: string }) => x.code ?? x.name
      const name = String(a.item?.name ?? '').trim().slice(0, 80)
      if (!name) return state
      const has = basket.some((b) => key(b) === key({ ...a.item, name }))
      return {
        ...state,
        shopping: {
          ...state.shopping,
          basket: has
            ? basket.filter((b) => key(b) !== key({ ...a.item, name }))
            : [...basket, { name, code: a.item.code, price: a.item.price, qty: Math.max(1, Math.min(20, a.item.qty ?? 1)) }].slice(-60),
        },
      }
    }
    case 'shopQty':
      return {
        ...state,
        shopping: {
          ...state.shopping,
          items: a.qty <= 0
            ? state.shopping.items.filter((i) => i.id !== a.id)
            : state.shopping.items.map((i) => (i.id === a.id ? { ...i, qty: a.qty } : i)),
        },
      }
    case 'shopRemove':
      return { ...state, shopping: { ...state.shopping, items: state.shopping.items.filter((i) => i.id !== a.id) } }
    case 'shopToggleCart':
      return {
        ...state,
        shopping: { ...state.shopping, items: state.shopping.items.map((i) => (i.id === a.id ? { ...i, inCart: !i.inCart } : i)) },
      }
    case 'shopCheckout': {
      // Items ticked "in cart" become an order; anything not ticked stays on the list for next time.
      const bought = state.shopping.items.filter((i) => i.inCart)
      if (!bought.length) return state
      const order = {
        id: uid(),
        items: bought.map(({ name, code, qty, price }) => ({ name, code, qty, price })),
        total: Math.round(bought.reduce((s, i) => s + (i.price ?? 0) * i.qty, 0) * 100) / 100,
        by: a.memberId,
        at: clockNow(),
      }
      return {
        ...state,
        shopping: { ...state.shopping, items: state.shopping.items.filter((i) => !i.inCart), orders: [...state.shopping.orders, order] },
      }
    }

    // ---------- editing ----------
    case 'updateTask':
      return { ...state, tasks: state.tasks.map((t) => (t.id === a.taskId ? { ...t, ...a.patch } : t)) }
    case 'addTasks':
      return { ...state, tasks: [...state.tasks, ...a.tasks.map((t) => ({ ...t, id: uid(), active: true, createdAt: clockNow() }))] }
    case 'upsertReward': {
      const { id, ...rest } = a.reward
      if (!rest.title?.trim() || !(rest.cost > 0)) return state
      return id && state.rewards.some((r) => r.id === id)
        ? { ...state, rewards: state.rewards.map((r) => (r.id === id ? { ...r, ...rest } : r)) }
        : { ...state, rewards: [...state.rewards, { ...rest, id: uid() }] }
    }
    case 'removeReward':
      return { ...state, rewards: state.rewards.filter((r) => r.id !== a.rewardId) }
    case 'setSettings':
      return {
        ...state,
        settings: {
          ...state.settings,
          ...(a.currencyName?.trim() ? { currencyName: a.currencyName.trim() } : {}),
          ...(a.wallet ? { wallet: a.wallet } : {}),
        },
      }

    // ---------- wallet & savings ----------
    case 'payAllowance': {
      // Credit this month's base pocket money to every child who hasn't had it yet.
      const credits = Object.entries(state.settings.wallet.members)
        .filter(([id, m]) => m.base > 0 && !allowancePaid(state, id, a.month) && state.members.some((x) => x.id === id))
        .map(([id, m]) => entry({ memberId: id, kind: 'allowance', amount: round2(m.base), month: a.month, by: a.by }))
      return credits.length ? { ...state, ledger: [...state.ledger, ...credits] } : state
    }
    case 'payout': {
      // Parent hands over real money (cash / Bit) – leaves the wallet. May go below zero as an advance (up to a month's pocket money).
      const amount = money(a.amount)
      if (!amount || amount > round2(walletBalance(state, a.memberId) + advanceLimit(state, a.memberId))) return state
      return { ...state, ledger: [...state.ledger, entry({ memberId: a.memberId, kind: 'payout', amount: -amount, note: a.note, by: a.by })] }
    }
    case 'adjust': {
      // Parent adds money (birthday gift) or takes some off (something broken) – with a note the child sees.
      const amount = typeof a.amount === 'number' && Number.isFinite(a.amount) ? round2(a.amount) : 0
      const note = String(a.note ?? '').trim().slice(0, 80)
      if (!amount || !note || !state.members.some((m) => m.id === a.memberId)) return state
      if (amount < 0 && -amount > walletBalance(state, a.memberId)) return state
      return { ...state, ledger: [...state.ledger, entry({ memberId: a.memberId, kind: 'adjust', amount, note, by: a.by })] }
    }
    case 'requestMoney': {
      const amount = money(a.amount)
      const reason = String(a.reason ?? '').trim().slice(0, 80)
      const open = (state.moneyRequests ?? []).filter((r) => r.memberId === a.memberId && r.status === 'requested').reduce((s, r) => s + r.amount, 0)
      if (!amount || amount + open > walletBalance(state, a.memberId)) return state
      const r = { id: uid(), memberId: a.memberId, amount, reason, status: 'requested' as const, at: clockNow() }
      return { ...state, moneyRequests: [...(state.moneyRequests ?? []), r].slice(-200) }
    }
    case 'resolveMoneyRequest': {
      const r = (state.moneyRequests ?? []).find((x) => x.id === a.id && x.status === 'requested')
      if (!r) return state
      const pay = a.pay && r.amount <= walletBalance(state, r.memberId)
      const done = { ...r, status: pay ? 'paid' as const : 'declined' as const, resolvedAt: clockNow(), by: a.by }
      return {
        ...state,
        moneyRequests: (state.moneyRequests ?? []).map((x) => (x.id === r.id ? done : x)),
        ledger: pay ? [...state.ledger, entry({ memberId: r.memberId, kind: 'payout', amount: -r.amount, note: r.reason || 'בקשה', by: a.by })] : state.ledger,
      }
    }
    case 'giveExtra': {
      const amount = money(a.amount)
      const note = String(a.note ?? '').trim().slice(0, 80)
      if (!amount || !note || !state.members.some((m) => m.id === a.memberId)) return state
      const x = { id: uid(), memberId: a.memberId, amount, note, by: a.by, at: clockNow() }
      return { ...state, extras: [...(state.extras ?? []), x] }
    }
    case 'removeExtra':
      return { ...state, extras: (state.extras ?? []).filter((x) => x.id !== a.id) }
    case 'saveActivity': {
      const a0 = cleanActivity(state, a.activity)
      if (!a0) return state
      const list = state.activities ?? []
      const old = list.find((x) => x.id === a0.id)
      const next: Activity = old ? { ...a0, skip: old.skip, rides: old.rides, createdAt: old.createdAt } : a0
      return { ...state, activities: old ? list.map((x) => (x.id === next.id ? next : x)) : [...list, next] }
    }
    case 'removeActivity':
      return { ...state, activities: (state.activities ?? []).filter((x) => x.id !== a.id) }
    case 'skipActivity': {
      if (!DATE.test(a.date)) return state
      return {
        ...state,
        activities: (state.activities ?? []).map((x) => {
          if (x.id !== a.id) return x
          const skip = (x.skip ?? []).filter((d) => d !== a.date && d >= addDays(dayKey(), -30))
          return { ...x, skip: a.skip ? [...skip, a.date] : skip }
        }),
      }
    }
    case 'setRide': {
      if (!DATE.test(a.date) || (a.leg !== 'to' && a.leg !== 'back')) return state
      const who = cleanRide(state, a.who)
      return {
        ...state,
        activities: (state.activities ?? []).map((x) => {
          if (x.id !== a.id) return x
          // Keep only recent per-day changes.
          const rides = Object.fromEntries(Object.entries(x.rides ?? {}).filter(([d]) => d >= addDays(dayKey(), -30)))
          rides[a.date] = { ...rides[a.date], [a.leg]: who }
          return { ...x, rides }
        }),
      }
    }
    case 'announce': {
      const text = String(a.text ?? '').trim().slice(0, 140)
      if (!text) return state
      const days = Math.min(30, Math.max(1, Math.round(Number(a.days) || 3)))
      const x = { id: uid(), text, icon: String(a.icon ?? '').slice(0, 8) || '📣', by: a.by, at: clockNow(), until: clockNow() + days * 864e5 }
      return { ...state, announcements: [...(state.announcements ?? []).filter((n) => n.until > clockNow() - 7 * 864e5), x].slice(-30) }
    }
    case 'removeAnnouncement':
      return { ...state, announcements: (state.announcements ?? []).filter((n) => n.id !== a.id) }
    case 'announceSeen': {
      if (!state.members.some((m) => m.id === a.memberId)) return state
      return { ...state, announcements: (state.announcements ?? []).map((n) => (n.id === a.id && !(n.seenBy ?? []).includes(a.memberId) ? { ...n, seenBy: [...(n.seenBy ?? []), a.memberId] } : n)) }
    }
    case 'sendKudos': {
      const text = String(a.text ?? '').trim().slice(0, 120)
      const ok = (id: string) => state.members.some((m) => m.id === id)
      if (!text || !ok(a.from) || !ok(a.to) || a.from === a.to) return state
      return { ...state, kudos: [...(state.kudos ?? []), { id: uid(), from: a.from, to: a.to, text, at: clockNow() }].slice(-300) }
    }
    case 'kudosSeen':
      return { ...state, kudos: (state.kudos ?? []).map((k) => (k.id === a.id ? { ...k, seen: true } : k)) }
    case 'setProfile': {
      // A child picks their own avatar and color.
      const emoji = typeof a.emoji === 'string' ? a.emoji.trim().slice(0, 8) : ''
      const color = typeof a.color === 'string' && /^[a-z]{3,10}$/.test(a.color) ? a.color : ''
      return { ...state, members: state.members.map((m) => (m.id === a.memberId ? { ...m, ...(emoji ? { emoji } : {}), ...(color ? { color } : {}) } : m)) }
    }
    case 'setMember': {
      const name = typeof a.name === 'string' ? a.name.trim().slice(0, 20) : ''
      const birthday = typeof a.birthday === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(a.birthday) ? a.birthday : a.birthday === '' ? '' : undefined
      return {
        ...state,
        members: state.members.map((m) => (m.id !== a.memberId ? m : {
          ...m,
          ...(name ? { name } : {}),
          ...(birthday !== undefined ? { birthday: birthday || undefined, ...(birthday ? { birthYear: Number(birthday.slice(0, 4)) } : {}) } : {}),
        })),
      }
    }
    case 'saveDate': {
      const title = String(a.title ?? '').trim().slice(0, 40)
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(a.date)) return state
      return { ...state, dates: [...(state.dates ?? []), { id: uid(), title, icon: String(a.icon ?? '').slice(0, 8) || '📌', date: a.date, yearly: !!a.yearly }].slice(-50) }
    }
    case 'removeDate':
      return { ...state, dates: (state.dates ?? []).filter((d) => d.id !== a.id) }
    case 'goalReached': {
      // Archive the goal and start counting again for the next one.
      const g = state.settings.goal
      return {
        ...state,
        goalsDone: [...(state.goalsDone ?? []), { title: g.title, icon: g.icon, target: g.target, reachedAt: clockNow() }],
        settings: { ...state.settings, goal: { ...g, since: clockNow() } },
      }
    }
    case 'saveDriver': {
      const name = String(a.name ?? '').trim().slice(0, 30)
      const icon = String(a.icon ?? '').trim().slice(0, 8) || '🚗'
      if (!name || (state.drivers ?? []).some((d) => d.name === name)) return state
      return { ...state, drivers: [...(state.drivers ?? []), { id: uid(), name, icon }].slice(-20) }
    }
    case 'removeDriver':
      return { ...state, drivers: (state.drivers ?? []).filter((d) => d.id !== a.id) }
    case 'convertCoins': {
      const w = state.settings.wallet
      const coins = Math.floor(a.coins)
      const amount = round2(coins / w.coinsPerShekel)
      const cap = w.members[a.memberId]?.bonusCap ?? 0
      if (!(coins > 0) || coins > coinsOf(state, a.memberId) || amount + convertedInMonth(state, a.memberId) > cap + 1e-9) return state
      return { ...state, ledger: [...state.ledger, entry({ memberId: a.memberId, kind: 'convert', amount, coins })] }
    }
    case 'deposit': {
      // Buys S&P 500 units at today's close. Dad's gift is promised now and added on the gift date.
      const w = state.settings.wallet
      const amount = money(a.amount)
      const term = w.members[a.memberId]?.termMonths
      const now = clockNow()
      const idx = indexAt(state.market, now)
      if (!amount || !term || !idx || amount > walletBalance(state, a.memberId) || savingsInvested(state, a.memberId) + amount > w.depositCap + 1e-9) return state
      const id = uid()
      return {
        ...state,
        deposits: [...state.deposits, {
          id, memberId: a.memberId, principal: amount, start: now, end: addMonths(now, term),
          startIndex: idx, units: amount / idx, gift: giftFor(state, a.memberId, amount, now), withdrawals: [], status: 'open',
        }],
        ledger: [...state.ledger, entry({ memberId: a.memberId, kind: 'deposit', amount: -amount, depositId: id })],
      }
    }
    case 'depositWithdraw': {
      // Sells units at today's close – whatever the market did is now real.
      const d = state.deposits.find((x) => x.id === a.depositId && x.status === 'open')
      const now = clockNow()
      const idx = indexAt(state.market, now)
      if (!d || !idx) return state
      const value = depositValue(d, state.market, now)
      const want = money(a.amount)
      if (!want || value <= 0) return state
      const closes = want >= value - 0.005
      const amount = closes ? value : want
      const units = closes ? unitsHeld(d, state.market, now) : amount / idx
      return {
        ...state,
        deposits: state.deposits.map((x) => (x.id === d.id
          ? { ...x, withdrawals: [...x.withdrawals, { amount, at: now, units }], ...(closes ? { status: 'closed' as const, closedAt: now } : {}) }
          : x)),
        ledger: [...state.ledger, entry({ memberId: d.memberId, kind: 'withdraw', amount, depositId: d.id })],
      }
    }
    case 'nudge': {
      const text = String(a.text ?? '').trim().slice(0, 300)
      if (!text || !state.members.some((m) => m.id === a.memberId)) return state
      const n = { id: uid(), memberId: a.memberId, text, by: a.by, at: clockNow() }
      return { ...state, nudges: [...(state.nudges ?? []), n].slice(-100) }
    }
    case 'saveReminder': {
      const r = a.reminder ?? {}
      const text = String(r.text ?? '').trim().slice(0, 100)
      const kids = (Array.isArray(r.for) ? r.for : []).filter((id) => state.members.some((m) => m.id === id && m.role !== 'parent'))
      if (!text || !kids.length) return state
      const list = state.reminders ?? []
      const old = r.id ? list.find((x) => x.id === r.id) : undefined
      const items = [...new Set((Array.isArray(r.items) ? r.items : []).map((s) => String(s).trim().slice(0, 60)).filter(Boolean))].slice(0, 20)
      const checked = Object.fromEntries(Object.entries(old?.checked ?? {}).filter(([id]) => kids.includes(id)).map(([id, v]) => [id, v.filter((i) => items.includes(i))]))
      const x: Reminder = {
        id: old?.id ?? uid(), text, icon: String(r.icon ?? '').slice(0, 8) || '📌', by: old?.by ?? a.by, at: old?.at ?? clockNow(), for: kids,
        date: DATE.test(String(r.date ?? '')) ? String(r.date) : dayKey(),
        ...(TIME.test(String(r.time ?? '')) ? { time: String(r.time) } : {}),
        items, checked, doneBy: Object.fromEntries(Object.entries(old?.doneBy ?? {}).filter(([id]) => kids.includes(id))),
      }
      const keep = list.filter((y) => y.id !== x.id && y.date >= addDays(dayKey(), -14))
      return { ...state, reminders: [...keep, x].slice(-60) }
    }
    case 'removeReminder':
      return { ...state, reminders: (state.reminders ?? []).filter((r) => r.id !== a.id) }
    case 'reminderCheck':
    case 'reminderDone':
      return {
        ...state,
        reminders: (state.reminders ?? []).map((r) => {
          if (r.id !== a.id || !r.for.includes(a.memberId)) return r
          if (a.type === 'reminderDone') {
            const doneBy = { ...r.doneBy }
            if (a.done) doneBy[a.memberId] = clockNow(); else delete doneBy[a.memberId]
            return { ...r, doneBy }
          }
          if (!(r.items ?? []).includes(a.item)) return r
          const mine = (r.checked?.[a.memberId] ?? []).filter((i) => i !== a.item)
          return { ...r, checked: { ...r.checked, [a.memberId]: a.on ? [...mine, a.item] : mine } }
        }),
      }
    case 'matchInvite': {
      const member = (id: string) => state.members.some((m) => m.id === id)
      if (!member(a.from) || !member(a.to) || a.from === a.to || !GAME_IDS.includes(a.game)) return state
      const r = a.rules
      const x: Match = {
        id: uid(), game: a.game, players: a.fromFirst ? [a.from, a.to] : [a.to, a.from], by: a.from, status: 'invited', moves: [],
        ...(a.game === 'checkers' ? { rules: { mustCapture: r?.mustCapture !== false, flyingKings: r?.flyingKings !== false, menCaptureBack: r?.menCaptureBack !== false } } : {}),
        ...(a.game === 'memory' ? { level: a.level === 'easy' || a.level === 'hard' ? a.level : 'medium' } : {}),
        seed: uid() + uid(),
        at: clockNow(), updatedAt: clockNow(),
      }
      return { ...state, matches: addMatch(state.matches, x) }
    }
    case 'matchRematch': {
      // 🔁 play again: invite the other player to the next round (they open this time) – or accept their invitation
      const m = (state.matches ?? []).find((x) => x.id === a.id)
      if (!m || m.status !== 'over' || myIndex(m, a.memberId) < 0) return state
      const next = (state.matches ?? []).filter((x) => x.rematchOf === m.id && x.status !== 'declined' && x.status !== 'cancelled')
      const theirs = next.find((x) => x.status === 'invited' && x.by !== a.memberId)
      if (theirs) return { ...state, matches: state.matches!.map((x) => (x.id === theirs.id ? { ...x, status: 'playing' as const, updatedAt: clockNow() } : x)) }
      if (next.length) return state
      const t = m.tally ?? { wins: {}, draws: 0, rounds: 0 }
      const won = m.winner === 0 || m.winner === 1 ? m.players[m.winner] : null
      const x: Match = {
        id: uid(), game: m.game, players: [m.players[1], m.players[0]], by: a.memberId, status: 'invited', moves: [],
        ...(m.rules ? { rules: m.rules } : {}), ...(m.level ? { level: m.level } : {}), seed: uid() + uid(), rematchOf: m.id,
        tally: { wins: won ? { ...t.wins, [won]: (t.wins[won] ?? 0) + 1 } : t.wins, draws: t.draws + (won ? 0 : 1), rounds: t.rounds + 1 },
        at: clockNow(), updatedAt: clockNow(),
      }
      return { ...state, matches: addMatch(state.matches, x) }
    }
    case 'matchAnswer':
    case 'matchMove':
    case 'matchLeave':
    case 'matchSetup': {
      const m = (state.matches ?? []).find((x) => x.id === a.id)
      if (!m) return state
      const me = myIndex(m, a.memberId)
      if (me < 0) return state
      let next: Match | null = null
      if (a.type === 'matchSetup') {
        if (m.status !== 'playing') return state
        if (m.game === 'ships') {
          // 🚢 hide my fleet (once)
          if (m.fleets?.[a.memberId] || !validFleet(a.fleet)) return state
          next = { ...m, fleets: { ...m.fleets, [a.memberId]: a.fleet.map((s) => ({ size: s.size, r: s.r, c: s.c, dir: s.dir })) }, updatedAt: clockNow() }
        } else if (m.game === 'bulls' || m.game === 'word') {
          // 🎯 my hidden code / 🔤 the word I wrote for the other one (once)
          const secret = m.game === 'bulls' ? (validCode(a.secret) ? a.secret : null) : cleanWord(a.secret)
          if (m.secrets?.[a.memberId] || !secret) return state
          next = { ...m, secrets: { ...m.secrets, [a.memberId]: secret }, updatedAt: clockNow() }
        } else return state
      } else if (a.type === 'matchAnswer') {
        if (m.status !== 'invited' || m.by === a.memberId) return state
        next = { ...m, status: a.accept ? 'playing' : 'declined', updatedAt: clockNow() }
      } else if (a.type === 'matchLeave') {
        if (m.status === 'invited') next = { ...m, status: m.by === a.memberId ? 'cancelled' : 'declined', updatedAt: clockNow() }
        else if (m.status === 'playing') next = { ...m, status: 'over', winner: me === 0 ? 1 : 0, resigned: a.memberId, updatedAt: clockNow() }
        else return state
      } else {
        if (m.status !== 'playing' || turnOf(m) !== me) return state
        if (TEXT_MOVES.includes(m.game) ? typeof a.move !== 'string' || a.move.length > 200 : typeof a.move !== 'number') return state
        const moved = { ...m, moves: [...m.moves, a.move], updatedAt: clockNow() }
        const out = matchOutcome(moved)
        if (!out) return state // not a legal move
        next = out.over ? { ...moved, status: 'over', winner: out.winner } : moved
      }
      return { ...state, matches: (state.matches ?? []).map((x) => (x.id === m.id ? next! : x)) }
    }
    case 'nudgeSeen':
      return { ...state, nudges: (state.nudges ?? []).map((n) => (n.id === a.id && !n.seenAt ? { ...n, seenAt: clockNow() } : n)) }
    case 'setSavingsGoal': {
      const name = String(a.name ?? '').trim().slice(0, 40)
      const amount = money(a.amount)
      const goals = { ...(state.savingsGoals ?? {}) }
      if (name && amount) goals[a.memberId] = { name, amount }
      else delete goals[a.memberId]
      return { ...state, savingsGoals: goals }
    }

    // ---------- testing ----------
    case 'resetActivity':
      // Fresh start, keeping the setup: family, chores, rewards and settings stay; everything that *happened* goes.
      return {
        ...state,
        tasks: state.tasks.filter((t) => t.kind !== 'homework'),
        completions: [],
        purchases: [],
        ledger: [],
        deposits: [],
        shopping: { items: [], orders: [], basket: state.shopping.basket },
        settings: { ...state.settings, goal: { ...state.settings.goal, since: clockNow() } },
      }
    case 'timeTravel': {
      // Test mode only: the app's clock jumps `days` ahead – a new day with new tasks, streaks, rotation, savings maturing.
      const days = Math.floor(a.days)
      if (!state.sandbox || !(days > 0) || days > 400 || state.sandbox.daysAdvanced + days > 800) return state
      let next: AppState = { ...state, sandbox: { ...state.sandbox, daysAdvanced: state.sandbox.daysAdvanced + days } }
      if (state.settings.wallet.autoAllowance) {
        syncClock(next)
        next = reducer(next, { type: 'payAllowance', month: monthKey(), by: 'auto' })
      }
      syncClock(next)
      return next
    }
  }
}
