/**
 * Pocket money and the kids' savings ("the bank of dad"). Rules: docs/DECISIONS.md, section W.
 *  - Savings follow the real S&P 500: a deposit buys index units at that day's close, its value goes up and down with the index.
 *  - Money can come out any time, at the day's value (a drop becomes a real loss).
 *  - 🎁 Dad's gift: on the gift date, dad adds as much as was deposited – only for money that stayed in. At most the child's
 *    monthly pocket money each calendar month (so money taken out and put back in doesn't get doubled again), and at most
 *    giftCap waiting at once.
 *    The gift is shown apart from the market, so it's clear what came from dad and what from the stock market.
 */
import type { AppState, Deposit, MarketData } from '../types'
import { indexAt } from './market'
import { clockNow, clockDate } from './clock'

const DAY = 864e5
export const round2 = (n: number) => Math.round(n * 100) / 100
export const shekel = (n: number) => `₪${round2(n).toLocaleString('he-IL', { maximumFractionDigits: 2 })}`
/** "+3.4%" / "−3.4%", isolated left-to-right so the sign stays in front inside Hebrew text. */
export const pct = (x: number) => `\u2066${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 1000) / 10)}%\u2069`

export const monthKey = (d = clockDate()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const HE_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר']
export const hebrewMonth = (key: string) => HE_MONTHS[Number(key.slice(5, 7)) - 1] ?? key

export function addMonths(ms: number, months: number): number {
  const d = new Date(ms)
  const day = d.getDate()
  d.setMonth(d.getMonth() + months)
  if (d.getDate() < day) d.setDate(0) // e.g. 31 Aug + 6 months → end of February
  return d.getTime()
}

export const daysLeft = (d: Deposit, now = clockNow()) => Math.max(0, Math.ceil((d.end - now) / DAY))
export const giftDue = (d: Deposit, now = clockNow()) => now >= d.end

const unitsOut = (d: Deposit, before = Infinity) => d.withdrawals.reduce((s, w) => (w.at < before ? s + w.units : s), 0)

/** ₪ of dad's gift this deposit got (or will get on the gift date, as things stand now). */
export const giftAmount = (d: Deposit) => round2(d.gift * Math.max(0, d.units - unitsOut(d, d.end)) / d.units)

/** Index units the deposit holds at `now` – including the gift once it arrived (bought at the gift date's close). */
export function unitsHeld(d: Deposit, m: MarketData | undefined, now = clockNow()): number {
  let u = d.units - unitsOut(d)
  if (giftDue(d, now)) {
    const g = giftAmount(d)
    const at = indexAt(m, d.end)
    if (g > 0 && at) u += g / at
  }
  return Math.max(0, u)
}

/** ₪ value today. */
export function depositValue(d: Deposit, m: MarketData | undefined, now = clockNow()): number {
  const idx = indexAt(m, now) ?? d.startIndex
  return round2(unitsHeld(d, m, now) * idx)
}

export const withdrawn = (d: Deposit) => round2(d.withdrawals.reduce((s, w) => s + w.amount, 0))

/**
 * Where the money came from – the lesson: what I put in, what the stock market did, what dad added.
 * value = principal − withdrawn + market + gift
 */
export function breakdown(ds: Deposit[], m: MarketData | undefined, now = clockNow()) {
  let principal = 0, out = 0, value = 0, gift = 0, giftPending = 0
  for (const d of ds) {
    principal += d.principal
    out += withdrawn(d)
    value += depositValue(d, m, now)
    if (giftDue(d, now)) gift += giftAmount(d)
    else if (d.status === 'open') giftPending += giftAmount(d)
  }
  const market = value + out - principal - gift
  return {
    principal: round2(principal), withdrawn: round2(out), value: round2(value), gift: round2(gift), giftPending: round2(giftPending),
    market: round2(market),
    /** Market gain/loss relative to the money that was in. */
    marketPct: principal > 0 ? market / principal : 0,
  }
}

/**
 * "What happens if I take X out now?" – shown before withdrawing.
 * Before the gift date, the gift shrinks in proportion to the units sold.
 */
export function whatIfWithdraw(d: Deposit, amount: number, m: MarketData | undefined, now = clockNow()) {
  const idx = indexAt(m, now) ?? d.startIndex
  const value = depositValue(d, m, now)
  const units = Math.min(unitsHeld(d, m, now), amount / idx)
  const giftLost = giftDue(d, now) ? 0 : round2(giftAmount(d) - giftAmount({ ...d, withdrawals: [...d.withdrawals, { amount, at: now, units }] }))
  // The part of this deposit's money (not counting the gift) that is up or down right now.
  const ownUnits = d.units - unitsOut(d)
  const ownCost = d.principal * ownUnits / d.units
  const marketNow = ownUnits * idx - ownCost
  return { value, units, giftLost, closes: amount >= value - 0.005, marketNow: round2(marketNow) }
}

/** 🎁 How much dad still doubles this calendar month: the monthly pocket money minus gifts already promised on this month's deposits. */
export function giftLeftThisMonth(s: AppState, memberId: string, now = clockNow()) {
  const month = monthKey(new Date(now))
  const used = s.deposits.reduce((sum, d) => (d.memberId === memberId && monthKey(new Date(d.start)) === month ? sum + d.gift : sum), 0)
  return round2(Math.max(0, (s.settings.wallet.members[memberId]?.base ?? 0) - used))
}

/** Gifts promised and still waiting for their date (what giftCap counts). */
export const giftWaiting = (s: AppState, memberId: string, now = clockNow()) =>
  round2(openDeposits(s, memberId).filter((d) => !giftDue(d, now)).reduce((sum, d) => sum + d.gift, 0))

/** Dad's gift for a new deposit of `amount`: as much as deposited – within this month's limit and the waiting-gifts cap. */
export function giftFor(s: AppState, memberId: string, amount: number, now = clockNow()) {
  const room = Math.min(giftLeftThisMonth(s, memberId, now), s.settings.wallet.giftCap - giftWaiting(s, memberId, now))
  return round2(Math.max(0, Math.min(amount, room)))
}

// ---------- per-child totals ----------

export const walletBalance = (s: AppState, memberId: string) =>
  round2(s.ledger.reduce((sum, e) => (e.memberId === memberId ? sum + e.amount : sum), 0))

export const openDeposits = (s: AppState, memberId: string) =>
  s.deposits.filter((d) => d.memberId === memberId && d.status === 'open')

/** Value of the child's savings today. */
export const savingsTotal = (s: AppState, memberId: string) =>
  round2(openDeposits(s, memberId).reduce((sum, d) => sum + depositValue(d, s.market), 0))

/** ₪ the child put in and hasn't taken out (what the deposit cap counts). */
export const savingsInvested = (s: AppState, memberId: string) =>
  round2(openDeposits(s, memberId).reduce((sum, d) => sum + Math.max(0, d.principal - withdrawn(d)), 0))

export const coinsConverted = (s: AppState, memberId: string) =>
  s.ledger.reduce((sum, e) => (e.memberId === memberId && e.kind === 'convert' ? sum + (e.coins ?? 0) : sum), 0)

/** ₪ already converted from coins in the given month (counts toward the monthly bonus cap). */
export function convertedInMonth(s: AppState, memberId: string, month = monthKey()) {
  return round2(s.ledger.reduce(
    (sum, e) => (e.memberId === memberId && e.kind === 'convert' && monthKey(new Date(e.at)) === month ? sum + e.amount : sum), 0))
}

export const allowancePaid = (s: AppState, memberId: string, month = monthKey()) =>
  s.ledger.some((e) => e.memberId === memberId && e.kind === 'allowance' && e.month === month)

/**
 * Everything that came to a child from the parents in a month – the "how much do I actually cost" picture:
 * pocket money, coins turned into money, parents' additions/deductions, dad's investment gifts,
 * and money given outside the wallet (a mall trip…).
 */
export function monthSummary(s: AppState, memberId: string, month = monthKey()) {
  const inMonth = (at: number) => monthKey(new Date(at)) === month
  const sum = (kind: string) => round2(s.ledger.reduce((t, e) => (e.memberId === memberId && e.kind === kind && inMonth(e.at) ? t + e.amount : t), 0))
  const allowance = sum('allowance')
  const converted = sum('convert')
  const adjusted = sum('adjust')
  const gifts = round2(s.deposits.reduce((t, d) => (d.memberId === memberId && inMonth(d.end) && d.end <= clockNow() ? t + giftAmount(d) : t), 0))
  const extrasList = (s.extras ?? []).filter((x) => x.memberId === memberId && inMonth(x.at))
  const extras = round2(extrasList.reduce((t, x) => t + x.amount, 0))
  const paidOut = round2(-sum('payout'))
  return { allowance, converted, adjusted, gifts, extras, extrasList, paidOut, total: round2(allowance + converted + adjusted + gifts + extras) }
}

export const previousMonth = (month = monthKey()) => {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/**
 * An advance: a parent may hand over more than the wallet holds, up to one month of base pocket money.
 * The wallet goes below zero, and the next pocket money pays it back by itself.
 */
export function advanceLimit(s: AppState, memberId: string): number {
  return Math.max(0, s.settings.wallet.members[memberId]?.base ?? 0)
}
