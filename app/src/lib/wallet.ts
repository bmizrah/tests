/**
 * Pocket money and the savings deposit ("the bank of dad"). Rules: docs/DECISIONS.md, section W.
 *  - Simple annual interest, accrued per day on the money actually inside the deposit.
 *  - Held to the end with no withdrawal → the interest is doubled.
 *  - Partial withdrawal is allowed: that money stops earning, and the doubling is lost for the whole deposit.
 *  - Withdrawing everything early closes the deposit: you get the balance + interest earned so far (not doubled).
 */
import type { AppState, Deposit } from '../types'

const DAY = 864e5
export const round2 = (n: number) => Math.round(n * 100) / 100
export const shekel = (n: number) => `₪${round2(n).toLocaleString('he-IL', { maximumFractionDigits: 2 })}`

export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
export const hebrewMonth = (key: string) => HE_MONTHS[Number(key.slice(5, 7)) - 1] ?? key

export function addMonths(ms: number, months: number): number {
  const d = new Date(ms)
  const day = d.getDate()
  d.setMonth(d.getMonth() + months)
  if (d.getDate() < day) d.setDate(0) // e.g. 31 Aug + 6 months → end of February
  return d.getTime()
}

export const daysLeft = (d: Deposit, now = Date.now()) => Math.max(0, Math.ceil((d.end - now) / DAY))
export const isMatured = (d: Deposit, now = Date.now()) => now >= d.end

export const depositBalance = (d: Deposit) => round2(d.principal - d.withdrawals.reduce((s, w) => s + w.amount, 0))

/** Interest earned from the start until `until` (capped at the end date), before any doubling. */
export function accruedInterest(d: Deposit, until = Date.now()): number {
  const stop = Math.min(until, d.end)
  let balance = d.principal
  let prev = d.start
  let shekelMs = 0
  for (const w of [...d.withdrawals].sort((a, b) => a.at - b.at)) {
    const t = Math.min(Math.max(w.at, d.start), stop)
    shekelMs += balance * (t - prev)
    balance -= w.amount
    prev = t
  }
  shekelMs += balance * Math.max(0, stop - prev)
  return round2((d.annualRate * shekelMs) / (365 * DAY))
}

/** What the deposit pays into the wallet at the end date, as things stand now. */
export function payoutAtEnd(d: Deposit): { total: number; interest: number; doubled: boolean } {
  const base = accruedInterest(d, d.end)
  const doubled = d.doubleAtEnd && d.withdrawals.length === 0
  const interest = round2(doubled ? base * 2 : base)
  return { total: round2(depositBalance(d) + interest), interest, doubled }
}

/** Closing early (withdrawing everything): balance + interest so far, no doubling. */
export const closeNowAmount = (d: Deposit, now = Date.now()) => round2(depositBalance(d) + accruedInterest(d, now))

/**
 * "What happens if I withdraw X now?" – the lesson screen.
 * Compares everything the child ends up with (withdrawn now + paid at the end) against holding on.
 */
export function whatIfWithdraw(d: Deposit, amount: number, now = Date.now()) {
  const hold = payoutAtEnd(d)
  const bal = depositBalance(d)
  if (amount >= bal) {
    const total = closeNowAmount(d, now)
    return { closes: true, now: total, atEnd: 0, total, lost: round2(hold.total - total), keepsDoubling: false, hold }
  }
  const after = payoutAtEnd({ ...d, withdrawals: [...d.withdrawals, { amount, at: now }] })
  const total = round2(amount + after.total)
  return { closes: false, now: amount, atEnd: after.total, total, lost: round2(hold.total - total), keepsDoubling: after.doubled, hold }
}

/** A brand-new deposit's result if held to the end – shown before depositing. */
export function previewDeposit(amount: number, months: number, annualRate: number, doubleAtEnd: boolean, now = Date.now()) {
  const d: Deposit = {
    id: 'preview', memberId: '', principal: amount, start: now, end: addMonths(now, months), annualRate, doubleAtEnd,
    withdrawals: [], status: 'open',
  }
  return { ...payoutAtEnd(d), end: d.end }
}

// ---------- per-child totals ----------

export const walletBalance = (s: AppState, memberId: string) =>
  round2(s.ledger.reduce((sum, e) => (e.memberId === memberId ? sum + e.amount : sum), 0))

export const openDeposits = (s: AppState, memberId: string) =>
  s.deposits.filter((d) => d.memberId === memberId && d.status === 'open')

export const savingsTotal = (s: AppState, memberId: string) =>
  round2(openDeposits(s, memberId).reduce((sum, d) => sum + depositBalance(d), 0))

export const coinsConverted = (s: AppState, memberId: string) =>
  s.ledger.reduce((sum, e) => (e.memberId === memberId && e.kind === 'convert' ? sum + (e.coins ?? 0) : sum), 0)

/** ₪ already converted from coins in the given month (counts toward the monthly bonus cap). */
export function convertedInMonth(s: AppState, memberId: string, month = monthKey()) {
  return round2(s.ledger.reduce(
    (sum, e) => (e.memberId === memberId && e.kind === 'convert' && monthKey(new Date(e.at)) === month ? sum + e.amount : sum), 0))
}

export const allowancePaid = (s: AppState, memberId: string, month = monthKey()) =>
  s.ledger.some((e) => e.memberId === memberId && e.kind === 'allowance' && e.month === month)
