/**
 * The family's rules for changing state. Pure and shared:
 * the browser applies an action immediately (snappy UI), the server applies the
 * same action authoritatively, saves it, and broadcasts the result to every device.
 */
import { addDays, coinsOf, dayKey, homeworkPoints, periodKey, taskPoints } from '../lib/game'
import {
  addMonths, allowancePaid, closeNowAmount, convertedInMonth, depositBalance, isMatured, payoutAtEnd, round2, savingsTotal, walletBalance,
} from '../lib/wallet'
import { createSeed, defaultWallet } from '../seed'
import type { AppState, Completion, FamilyGoal, LedgerEntry, Reward, ShoppingItem, Task, WalletSettings } from '../types'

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
  | { type: 'depositClaim'; depositId: string }
  // testing
  | { type: 'resetActivity' }
  | { type: 'timeTravel'; days: number }

/** Actions only a parent (signed in with a PIN) may perform. */
export const PARENT_ONLY: ReadonlySet<Action['type']> = new Set([
  'review', 'archiveTask', 'grant', 'cancelPurchase', 'setGoal', 'reset', 'shopToggleCart', 'shopCheckout',
  'updateTask', 'addTasks', 'upsertReward', 'removeReward', 'setSettings', 'payAllowance', 'payout',
  'resetActivity', 'timeTravel',
])

/** Every action type – the server rejects anything else. */
export const ACTION_TYPES: ReadonlySet<Action['type']> = new Set<Action['type']>([
  'complete', 'undo', 'mentor', 'review', 'addTask', 'archiveTask', 'addTest', 'buy', 'grant', 'cancelPurchase',
  'setGoal', 'reset', 'shopAdd', 'shopQty', 'shopRemove', 'shopToggleCart', 'shopCheckout',
  'updateTask', 'addTasks', 'upsertReward', 'removeReward', 'setSettings',
  'payAllowance', 'payout', 'convertCoins', 'deposit', 'depositWithdraw', 'depositClaim',
  'resetActivity', 'timeTravel',
])

const money = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? round2(n) : 0)

const entry = (e: Omit<LedgerEntry, 'id' | 'at'>): LedgerEntry => ({ ...e, id: uid(), at: Date.now() })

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
    settings: { ...s.settings, wallet: s.settings.wallet ?? defaultWallet() },
  }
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
        points: task.kind === 'homework' ? homeworkPoints(task) : taskPoints(task, a.memberId),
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

    // ---------- editing ----------
    case 'updateTask':
      return { ...state, tasks: state.tasks.map((t) => (t.id === a.taskId ? { ...t, ...a.patch } : t)) }
    case 'addTasks':
      return { ...state, tasks: [...state.tasks, ...a.tasks.map((t) => ({ ...t, id: uid(), active: true, createdAt: Date.now() }))] }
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
      // Parent hands over real money (cash / Bit) – leaves the wallet.
      const amount = money(a.amount)
      if (!amount || amount > walletBalance(state, a.memberId)) return state
      return { ...state, ledger: [...state.ledger, entry({ memberId: a.memberId, kind: 'payout', amount: -amount, note: a.note, by: a.by })] }
    }
    case 'convertCoins': {
      const w = state.settings.wallet
      const coins = Math.floor(a.coins)
      const amount = round2(coins / w.coinsPerShekel)
      const cap = w.members[a.memberId]?.bonusCap ?? 0
      if (!(coins > 0) || coins > coinsOf(state, a.memberId) || amount + convertedInMonth(state, a.memberId) > cap + 1e-9) return state
      return { ...state, ledger: [...state.ledger, entry({ memberId: a.memberId, kind: 'convert', amount, coins })] }
    }
    case 'deposit': {
      const w = state.settings.wallet
      const amount = money(a.amount)
      const term = w.members[a.memberId]?.termMonths
      if (!amount || !term || amount > walletBalance(state, a.memberId) || savingsTotal(state, a.memberId) + amount > w.depositCap) return state
      const now = Date.now()
      const id = uid()
      return {
        ...state,
        deposits: [...state.deposits, {
          id, memberId: a.memberId, principal: amount, start: now, end: addMonths(now, term),
          annualRate: w.annualRate, doubleAtEnd: w.doubleAtEnd, withdrawals: [], status: 'open',
        }],
        ledger: [...state.ledger, entry({ memberId: a.memberId, kind: 'deposit', amount: -amount, depositId: id })],
      }
    }
    case 'depositWithdraw': {
      const d = state.deposits.find((x) => x.id === a.depositId && x.status === 'open')
      const amount = money(a.amount)
      if (!d || !amount || isMatured(d)) return state
      const bal = depositBalance(d)
      if (amount >= bal) {
        // Everything out early: balance + interest so far, no doubling.
        const paid = closeNowAmount(d)
        return {
          ...state,
          deposits: state.deposits.map((x) => (x.id === d.id ? { ...x, status: 'closed', paidOut: paid, closedAt: Date.now() } : x)),
          ledger: [...state.ledger, entry({ memberId: d.memberId, kind: 'withdraw', amount: paid, depositId: d.id, note: 'סגירה מוקדמת' })],
        }
      }
      return {
        ...state,
        deposits: state.deposits.map((x) => (x.id === d.id ? { ...x, withdrawals: [...x.withdrawals, { amount, at: Date.now() }] } : x)),
        ledger: [...state.ledger, entry({ memberId: d.memberId, kind: 'withdraw', amount, depositId: d.id })],
      }
    }
    case 'depositClaim': {
      const d = state.deposits.find((x) => x.id === a.depositId && x.status === 'open')
      if (!d || !isMatured(d)) return state
      const { total, doubled } = payoutAtEnd(d)
      return {
        ...state,
        deposits: state.deposits.map((x) => (x.id === d.id ? { ...x, status: 'closed', paidOut: total, closedAt: Date.now() } : x)),
        ledger: [...state.ledger, entry({ memberId: d.memberId, kind: 'matured', amount: total, depositId: d.id, note: doubled ? 'כולל הכפלה' : undefined })],
      }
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
        shopping: { items: [], orders: [] },
        settings: { ...state.settings, goal: { ...state.settings.goal, since: Date.now() } },
      }
    case 'timeTravel': {
      // Test mode only: pretend `days` passed for savings, so a deposit can mature in front of the kids.
      const days = Math.floor(a.days)
      if (!state.sandbox || !(days > 0) || days > 400) return state
      const ms = days * 864e5
      return {
        ...state,
        deposits: state.deposits.map((d) => (d.status === 'open'
          ? { ...d, start: d.start - ms, end: d.end - ms, withdrawals: d.withdrawals.map((w) => ({ ...w, at: w.at - ms })) }
          : d)),
        sandbox: { ...state.sandbox, daysAdvanced: state.sandbox.daysAdvanced + days },
      }
    }
  }
}
