export type Role = 'parent' | 'teen' | 'kid'

export interface Member {
  id: string
  name: string
  role: Role
  emoji: string
  /** Tailwind color family used for this member (e.g. "sky"). */
  color: string
  birthYear: number
  /** YYYY-MM-DD (or MM-DD) – for the 🎂 countdown. */
  birthday?: string
}

/** 📣 A parent's message to everyone, shown at the top of every home screen until it expires. */
export interface Announcement {
  id: string
  text: string
  icon: string
  by: string
  at: number
  until: number
  /** 👀 who tapped "seen" – it leaves the top of their home screen, and the parents see who saw it. */
  seenBy?: string[]
}

/** 📌 A reminder for children – no coins, just "don't forget" (pack for the trip, bring gym clothes). */
export interface Reminder {
  id: string
  text: string
  icon: string
  by: string
  at: number
  /** Children it is for. */
  for: string[]
  /** The day it is for (YYYY-MM-DD) – it leaves the lists after that day. */
  date: string
  /** Optional HH:MM – the phone reminder comes then (otherwise the evening before and that morning). */
  time?: string
  /** Optional checklist (hat, water bottle…). */
  items?: string[]
  /** Per child: the items they ticked. */
  checked?: Record<string, string[]>
  /** Per child: when they tapped "done". */
  doneBy?: Record<string, number>
}

/** 📱 A game between two phones. players[0] moves first. Moves: four in a row = column numbers, checkers = "r,c;r,c…". */
export interface Match {
  id: string
  game: 'checkers' | 'fourRow' | 'ttt' | 'reversi' | 'ships' | 'memory' | 'bulls' | 'word' | 'backgammon' | 'chess'
  players: [string, string]
  /** Who sent the invitation. */
  by: string
  status: 'invited' | 'playing' | 'over' | 'declined' | 'cancelled'
  moves: (number | string)[]
  rules?: { mustCapture: boolean; flyingKings: boolean; menCaptureBack: boolean }
  /** 🃏 card count (memory) */
  level?: 'easy' | 'medium' | 'hard'
  /** 🎲 the same cards / dice on both phones */
  seed?: string
  /** 🎯🔤 each player's hidden code / the word they wrote for the other (by memberId) – play starts once both are in */
  secrets?: Record<string, string>
  /** 🚢 Each player's hidden fleet (by memberId) – shooting starts once both are in. */
  fleets?: Record<string, { size: number; r: number; c: number; dir: 'h' | 'v' }[]>
  /** At the end: 0 / 1 = that player won, null = a draw. */
  winner?: 0 | 1 | null
  /** Who gave up (memberId), if someone did. */
  resigned?: string
  /** 🔁 "Play again": the game this one follows, and the score of the earlier rounds (wins by memberId, draws). */
  rematchOf?: string
  tally?: { wins: Record<string, number>; draws: number; rounds: number }
  at: number
  updatedAt: number
}

/** 🔄 "Take my chore this week" (optionally: and I'll take yours) – between siblings, for one week only. */
export interface SwapRequest {
  id: string
  /** Sunday of the week it's for */
  week: string
  from: string
  to: string
  /** The asker's chore this week. */
  taskId: string
  /** Optional: the other child's chore that the asker takes instead. */
  backTaskId?: string
  status: 'open' | 'accepted' | 'declined' | 'cancelled'
  at: number
  answeredAt?: number
}

/** ❤️ "Well done / thank you" from one family member to another. */
export interface Kudos {
  id: string
  from: string
  to: string
  text: string
  at: number
  seen?: boolean
}

/** A date the family wants to count down to (anniversary, trip, holiday). */
export interface FamilyDate {
  id: string
  title: string
  icon: string
  /** YYYY-MM-DD */
  date: string
  /** Every year on the same day. */
  yearly: boolean
}

/** 🏆 A family goal that was reached. */
export interface GoalDone {
  title: string
  icon: string
  target: number
  reachedAt: number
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
  /** With approval: the child sends a photo (📸 the tidy room) when marking it done. */
  needsPhoto?: boolean
  /** Optional per-child points (age-adjusted); falls back to `points`. */
  pointsFor?: Record<string, number>
  /** YYYY-MM-DD, homework only */
  dueDate?: string
  active: boolean
  /** Parent switched it off: stays in the parent's list, children don't see it. */
  hidden?: boolean
  /** Weekdays it shows up on (0 = Sunday … 6 = Saturday). Empty/missing = every day. */
  days?: number[]
  /** Rotation: a parent's swap for one week – week start (YYYY-MM-DD) → child who does it that week. */
  weekOwner?: Record<string, string>
  /** Rotation of a daily task: 'day' (default) = a different child every day, 'week' = one child all week. Weekly tasks always rotate by week. */
  rotate?: 'day' | 'week'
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
  /** Mentoring: the sibling who was helped – also gets points. */
  partnerId?: string
  /** Mentoring: what the helped sibling gets (less than the helper). Missing on old records = same as points. */
  partnerPoints?: number
  /** daily → YYYY-MM-DD, weekly → W:YYYY-MM-DD (week start), once → "once" */
  periodKey: string
  points: number
  status: CompletionStatus
  createdAt: number
  /** Proof photo id (stored on the server, deleted after two weeks). */
  photo?: string
  /** Parent's words to the child when reviewing (why it came back / well done). */
  note?: string
  /** Extra coins the parent added on approval (already included in `points`). */
  bonus?: number
  reviewedAt?: number
  /** The parent who approved / sent it back (or recorded it). */
  reviewedBy?: string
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
  /** Months until dad's gift (a deposit left untouched this long gets dad's gift). */
  termMonths: number
}

export interface WalletSettings {
  /** Coins per ₪1. */
  coinsPerShekel: number
  /** Max ₪ (net of withdrawals) a child can have invested at once. */
  depositCap: number
  /** Max ₪ dad adds ("🎁 a gift from dad") per child to deposits that are still waiting for their gift date. */
  giftCap: number
  /** Credit the base pocket money by itself on the 1st of every month. */
  autoAllowance?: boolean
  members: Record<string, AllowanceSettings>
}

export interface Settings {
  currencyName: string
  goal: FamilyGoal
  wallet: WalletSettings
}

export type LedgerKind = 'allowance' | 'convert' | 'deposit' | 'withdraw' | 'matured' | 'payout' | 'adjust'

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

/**
 * Money a child put into the "S&P 500" savings (docs/DECISIONS.md, section W).
 * It buys index units at that day's close; its value moves with the real index.
 * On `end` dad adds his gift (if nothing was taken out before, in proportion to what stayed) – the gift is invested too.
 */
export interface Deposit {
  id: string
  memberId: string
  /** ₪ the child put in. */
  principal: number
  start: number
  /** Gift date. */
  end: number
  /** S&P 500 close used to buy (the last close on or before `start`). */
  startIndex: number
  /** Index units bought = principal / startIndex. */
  units: number
  /** ₪ dad promised to add on `end` if nothing is withdrawn before it. */
  gift: number
  /** ₪ taken out, and the index units that sold. */
  withdrawals: { amount: number; at: number; units: number }[]
  status: 'open' | 'closed'
  closedAt?: number
}

/** A child asks for money from their wallet (cash / Bit). The parent pays it (it leaves the wallet) or declines. */
export interface MoneyRequest {
  id: string
  memberId: string
  amount: number
  reason: string
  status: 'requested' | 'paid' | 'declined'
  at: number
  resolvedAt?: number
  by?: string
}

/**
 * Money a parent gave outside the wallet (a mall trip, a class trip…). Doesn't touch the wallet –
 * it's there so the child sees how much money really comes to them each month.
 */
export interface ExtraMoney {
  id: string
  memberId: string
  amount: number
  note: string
  by: string
  at: number
}

/**
 * A class / private lesson / event on the family board (📅). Weekly (`days`) or one time (`date`).
 * Everyone sees it; only parents add and change it.
 */
export interface Activity {
  id: string
  title: string
  icon: string
  /** Who goes (children and/or parents). */
  memberIds: string[]
  /** Weekdays (0 = Sunday). Ignored when `date` is set. */
  days: number[]
  /** One-time event: YYYY-MM-DD. */
  date?: string
  /** One-time event over several days (אמא באילת): last day. */
  dateEnd?: string
  /** HH:MM – empty for an all-day item. */
  time: string
  end?: string
  place?: string
  /** Who drives there / back: a parent's id, 'carpool', 'self'; empty = not decided. */
  rideTo?: string
  rideBack?: string
  /** No ride needed at all (at school, online…). */
  noRide?: boolean
  /** Changed for one day only: date → who drives. */
  rides?: Record<string, { to?: string; back?: string }>
  /** What to take (🥪 food, 💧 water…). */
  bring?: string[]
  note?: string
  /** Weekly: season start / end (YYYY-MM-DD). */
  from?: string
  until?: string
  /** Weekly: dates it doesn't happen. */
  skip?: string[]
  createdAt: number
}

/** Someone else who can drive the kids (סבתא, a neighbour…) – chosen in "who drives". */
export interface Driver {
  id: string
  name: string
  icon: string
}

/** Just for the two parents (💑) – kept on the server apart from the family state; children never receive it. */
export interface AgendaItem {
  id: string
  title: string
  icon: string
  days: number[]
  date?: string
  time?: string
  end?: string
  note?: string
  by: string
  createdAt: number
}

/** A reminder a parent sent to a child ("🔔 you still haven't…"). Shown until the child taps "got it". */
export interface Nudge {
  id: string
  memberId: string
  text: string
  /** Parent who sent it. */
  by: string
  at: number
  seenAt?: number
}

/** A savings goal the child picked, e.g. AirPods. */
export interface SavingsGoal {
  name: string
  amount: number
}

export interface MarketData {
  /** S&P 500 daily closes, oldest first: [YYYY-MM-DD, close]. */
  spx: [string, number][]
  updatedAt: number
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
  /** A child asked for it – waits for a parent's OK before it goes to the cart. */
  pending?: boolean
  /** "🔔 It ran out" – a child noticed something we always buy is finished. */
  ranOut?: boolean
}

/** Something on the fixed basket (🧺 what we buy every time). */
export interface BasketItem {
  name: string
  code?: string
  price?: number
  qty: number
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
  basket?: BasketItem[]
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
  /** Per child. */
  savingsGoals?: Record<string, SavingsGoal>
  nudges?: Nudge[]
  moneyRequests?: MoneyRequest[]
  activities?: Activity[]
  announcements?: Announcement[]
  reminders?: Reminder[]
  /** 📱 games between two phones */
  matches?: Match[]
  kudos?: Kudos[]
  /** 🔄 Siblings swapping this week's rotation chores. */
  swaps?: SwapRequest[]
  dates?: FamilyDate[]
  goalsDone?: GoalDone[]
  drivers?: Driver[]
  extras?: ExtraMoney[]
  /** Kept up to date by the server (FRED). */
  market?: MarketData
  /** Set while the family is in test mode – the server keeps a snapshot to return to. */
  sandbox?: { startedAt: number; by: string; daysAdvanced: number }
}
