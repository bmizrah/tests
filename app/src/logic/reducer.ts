/**
 * The family's rules for changing state. Pure and shared:
 * the browser applies an action immediately (snappy UI), the server applies the
 * same action authoritatively, saves it, and broadcasts the result to every device.
 */
import { addDays, dayKey, homeworkPoints, periodKey } from '../lib/game'
import { createSeed } from '../seed'
import type { AppState, Completion, FamilyGoal, ShoppingItem, Task } from '../types'

export const MENTOR_POINTS = 20
export const STUDY_SESSION_POINTS = 20

const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/-/g, '').slice(0, 12)

export type NewShoppingItem = Pick<ShoppingItem, 'name' | 'code' | 'price' | 'unit'> & { qty?: number }

export type Action =
  | { type: 'complete'; taskId: string; memberId: string }
  | { type: 'undo'; completionId: string }
  | { type: 'mentor'; teenId: string; kidId: string; note: string }
  | { type: 'review'; completionId: string; approve: boolean }
  | { type: 'addTask'; task: Omit<Task, 'id' | 'active' | 'createdAt'> }
  | { type: 'archiveTask'; taskId: string }
  | { type: 'addTest'; memberId: string; subject: string; date: string }
  | { type: 'buy'; rewardId: string; memberId: string }
  | { type: 'grant'; purchaseId: string }
  | { type: 'cancelPurchase'; purchaseId: string }
  | { type: 'setGoal'; goal: Omit<FamilyGoal, 'since'>; reset: boolean }
  | { type: 'reset' }
  | { type: 'shopAdd'; item: NewShoppingItem; memberId: string }
  | { type: 'shopQty'; id: string; qty: number }
  | { type: 'shopRemove'; id: string }
  | { type: 'shopToggleCart'; id: string }
  | { type: 'shopCheckout'; memberId: string }

/** Actions only a parent (signed in with a PIN) may perform. */
export const PARENT_ONLY: ReadonlySet<Action['type']> = new Set([
  'review', 'archiveTask', 'grant', 'cancelPurchase', 'setGoal', 'reset', 'shopToggleCart', 'shopCheckout',
])

/** addTask is parent-only, except a child adding their own homework. */
export function requiresParent(a: Action): boolean {
  if (a.type === 'addTask') return !(a.task.kind === 'homework' && a.task.assignees.length === 1 && a.task.assignees[0] === a.task.createdBy)
  return PARENT_ONLY.has(a.type)
}

/** Bring older saved states up to the current shape. */
export function migrate(s: AppState): AppState {
  return { ...s, shopping: s.shopping ?? { items: [], orders: [] } }
}

export function reducer(state: AppState, a: Action): AppState {
  switch (a.type) {
    case 'complete': {
      const task = state.tasks.find((t) => t.id === a.taskId)
      if (!task) return state
      const pk = periodKey(task)
      const taken = state.completions.some(
        (c) => c.taskId === task.id && c.periodKey === pk && c.status !== 'rejected' &&
          (task.kind === 'bounty' || c.memberId === a.memberId),
      )
      if (taken) return state
      const c: Completion = {
        id: uid(),
        taskId: task.id,
        title: task.title,
        memberId: a.memberId,
        periodKey: pk,
        points: task.kind === 'homework' ? homeworkPoints(task) : task.points,
        status: task.needsApproval ? 'pending' : 'approved',
        createdAt: Date.now(),
      }
      return { ...state, completions: [...state.completions, c] }
    }
    case 'undo':
      return { ...state, completions: state.completions.filter((c) => c.id !== a.completionId) }
    case 'mentor': {
      const c: Completion = {
        id: uid(),
        taskId: 'mentor',
        title: a.note ? `שעת מנטור: ${a.note}` : 'שעת מנטור',
        memberId: a.teenId,
        partnerId: a.kidId,
        periodKey: dayKey(),
        points: MENTOR_POINTS,
        status: 'pending',
        createdAt: Date.now(),
      }
      return { ...state, completions: [...state.completions, c] }
    }
    case 'review':
      return {
        ...state,
        completions: state.completions.map((c) =>
          c.id === a.completionId ? { ...c, status: a.approve ? 'approved' : 'rejected' } : c,
        ),
      }
    case 'addTask':
      return { ...state, tasks: [...state.tasks, { ...a.task, id: uid(), active: true, createdAt: Date.now() }] }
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
        needsApproval: false,
        dueDate: due,
        active: true,
        createdBy: a.memberId,
        createdAt: Date.now(),
      }))
      return { ...state, tasks: [...state.tasks, ...tasks] }
    }
    case 'buy': {
      const r = state.rewards.find((x) => x.id === a.rewardId)
      if (!r) return state
      return {
        ...state,
        purchases: [
          ...state.purchases,
          { id: uid(), rewardId: r.id, title: r.title, memberId: a.memberId, cost: r.cost, status: 'requested', createdAt: Date.now() },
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
        settings: { ...state.settings, goal: { ...a.goal, since: a.reset ? Date.now() : state.settings.goal.since } },
      }
    case 'reset':
      return createSeed()

    // ---------- shopping ----------
    case 'shopAdd': {
      const name = a.item.name.trim()
      if (!name) return state
      const items = state.shopping.items
      // Same product (or same free-text name) already on the list → just add to the quantity.
      const same = items.find((i) => (a.item.code ? i.code === a.item.code : !i.code && i.name === name))
      const qty = Math.max(1, a.item.qty ?? 1)
      const next = same
        ? items.map((i) => (i === same ? { ...i, qty: i.qty + qty } : i))
        : [...items, { id: uid(), name, code: a.item.code, price: a.item.price, unit: a.item.unit, qty, addedBy: a.memberId, addedAt: Date.now(), inCart: false }]
      return { ...state, shopping: { ...state.shopping, items: next } }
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
        at: Date.now(),
      }
      return {
        ...state,
        shopping: { items: state.shopping.items.filter((i) => !i.inCart), orders: [...state.shopping.orders, order] },
      }
    }
  }
}
