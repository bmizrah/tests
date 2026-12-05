export type Role = 'parent' | 'teen' | 'kid'

export interface Member {
  id: string
  name: string
  role: Role
  emoji: string
  /** Tailwind color family used for this member (e.g. "sky"). */
  color: string
  birthYear: number
}

/**
 * routine  – personal recurring task (make bed, pack bag)
 * rotation – shared chore whose owner rotates weekly between assignees
 * oneoff   – single task assigned by a parent
 * bounty   – open task, first child to complete it gets the points
 * homework – homework / test-prep item with a due date
 */
export type TaskKind = 'routine' | 'rotation' | 'oneoff' | 'bounty' | 'homework'
export type Recurrence = 'daily' | 'weekly' | 'once'

export interface Task {
  id: string
  title: string
  icon: string
  points: number
  kind: TaskKind
  recurrence: Recurrence
  /** For rotation: the rotation order. For bounty: empty = all children. */
  assignees: string[]
  needsApproval: boolean
  /** Optional per-child points (age-adjusted); falls back to `points`. */
  pointsFor?: Record<string, number>
  /** YYYY-MM-DD, homework only */
  dueDate?: string
  active: boolean
  /** Parent switched it off: stays in the parent's list, children don't see it. */
  hidden?: boolean
  createdBy: string
  createdAt: number
}

export type CompletionStatus = 'pending' | 'approved' | 'rejected'

export interface Completion {
  id: string
  /** task id, or "mentor" for a mentoring session */
  taskId: string
  title: string
  memberId: string
  /** Mentoring: the sibling who was helped – also gets the points. */
  partnerId?: string
  /** daily → YYYY-MM-DD, weekly → W:YYYY-MM-DD (week start), once → "once" */
  periodKey: string
  points: number
  status: CompletionStatus
  createdAt: number
}

export interface Reward {
  id: string
  title: string
  icon: string
  cost: number
  roles: Role[]
  /** Optional: restrict to specific members (e.g. the car → only Gal). */
  onlyFor?: string[]
}

export interface Purchase {
  id: string
  rewardId: string
  title: string
  memberId: string
  cost: number
  status: 'requested' | 'granted'
  createdAt: number
}

export interface FamilyGoal {
  title: string
  icon: string
  target: number
  /** Points earned from this timestamp onward count toward the goal. */
  since: number
}

/** Per-child pocket-money settings (₪ per month). */
export interface AllowanceSettings {
  base: number
  /** Max ₪ per calendar month that can come from converting coins. */
  bonusCap: number
  /** Length of a savings deposit, in months. */
  termMonths: number
}

export interface WalletSettings {
  /** Coins per ₪1. */
  coinsPerShekel: number
  /** Annual simple interest, e.g. 0.1 = 10%. */
  annualRate: number
  /** Max ₪ in open deposits per child. */
  depositCap: number
  /** Parent doubles the interest when a deposit is held to the end untouched. */
  doubleAtEnd: boolean
  members: Record<string, AllowanceSettings>
}

export interface Settings {
  currencyName: string
  goal: FamilyGoal
  wallet: WalletSettings
}

export type LedgerKind = 'allowance' | 'convert' | 'deposit' | 'withdraw' | 'matured' | 'payout'

/** A line in a child's wallet (₪). The balance is the sum of `amount`. */
export interface LedgerEntry {
  id: string
  memberId: string
  kind: LedgerKind
  amount: number
  /** convert: coins spent */
  coins?: number
  /** allowance: YYYY-MM it was credited for */
  month?: string
  depositId?: string
  note?: string
  by?: string
  at: number
}

export interface Deposit {
  id: string
  memberId: string
  principal: number
  start: number
  end: number
  annualRate: number
  doubleAtEnd: boolean
  withdrawals: { amount: number; at: number }[]
  status: 'open' | 'closed'
  /** ₪ returned to the wallet when closed (matured or fully withdrawn). */
  paidOut?: number
  closedAt?: number
}

export interface ShoppingItem {
  id: string
  name: string
  /** Shufersal item code (barcode) when matched to the catalog. */
  code?: string
  price?: number
  unit?: string
  qty: number
  addedBy: string
  addedAt: number
  /** Ticked off while filling the Shufersal cart. */
  inCart: boolean
}

export interface ShoppingOrder {
  id: string
  items: { name: string; code?: string; qty: number; price?: number }[]
  total: number
  by: string
  at: number
}

export interface Shopping {
  items: ShoppingItem[]
  orders: ShoppingOrder[]
}

/** A product from Shufersal's public price-transparency file (online store). */
export interface Product {
  code: string
  name: string
  manufacturer: string
  price: number
  unit: string
  weighted: boolean
  /** Best current deal for everyone (no club card), from Shufersal's public promotions file. */
  deal?: Deal
}

export interface Deal {
  /** Shufersal's own short text, e.g. "2ב25 זיתים ירוקים…" */
  description: string
  /** Buy this many… */
  minQty: number
  /** …for this total. */
  total: number
  /** Price per unit inside the deal (total / minQty). */
  unitPrice: number
  /** YYYY-MM-DD */
  ends: string
}

/** A deal on something the family buys or has on the list. */
export interface FamilyDeal extends Deal {
  code: string
  name: string
  /** Regular price per unit. */
  price: number
  /** 0–100 */
  savingPct: number
}

/** A personal coupon in the parent's Shufersal account, as the bookmarklet reported it. */
export interface FamilyCoupon {
  id: string
  /** e.g. "ממגוון מרכך כביסה מרוכז 1 ליטר סופלין ב- 6.90₪" */
  title: string
  /** e.g. "קופון מועדון" */
  type: string
  expires?: number
  activated: boolean
  /** Products the family buys (or has on the list) that the coupon covers. */
  matches: { code: string; name: string }[]
}

export interface AppState {
  version: 1
  members: Member[]
  tasks: Task[]
  completions: Completion[]
  rewards: Reward[]
  purchases: Purchase[]
  settings: Settings
  shopping: Shopping
  ledger: LedgerEntry[]
  deposits: Deposit[]
  /** Set while the family is in test mode – the server keeps a snapshot to return to. */
  sandbox?: { startedAt: number; by: string; daysAdvanced: number }
}
