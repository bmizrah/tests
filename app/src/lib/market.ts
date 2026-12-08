/**
 * The S&P 500 index, as the kids' savings follow it.
 * Daily closes come from FRED (the St. Louis Fed's public data, series SP500): price only, in dollars, no dividends.
 * The server keeps them in the shared state (state.market), so the browser and the server value savings the same way.
 */
import type { AppState, MarketData } from '../types'
import { clockNow } from './clock'

const DAY = 864e5

/** Calendar date (YYYY-MM-DD, UTC) of a timestamp – the trading day a close belongs to. */
export const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** The last close on or before `ms` (weekends and holidays use the previous trading day). */
export function indexAt(m: MarketData | undefined, ms: number): number | undefined {
  const rows = m?.spx
  if (!rows?.length) return undefined
  const day = dayOf(ms)
  let lo = 0, hi = rows.length - 1, found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (rows[mid][0] <= day) { found = mid; lo = mid + 1 } else hi = mid - 1
  }
  return found >= 0 ? rows[found][1] : undefined
}

export const latestClose = (m: MarketData | undefined) => m?.spx.at(-1)

/** Change of the last close vs the one before it, e.g. 0.004 = +0.4%. */
export function lastDayChange(m: MarketData | undefined): number | undefined {
  const r = m?.spx
  if (!r || r.length < 2) return undefined
  return r[r.length - 1][1] / r[r.length - 2][1] - 1
}

/** Closes from `fromMs` on – for the small chart. */
export const closesSince = (m: MarketData | undefined, fromMs: number) => (m?.spx ?? []).filter(([d]) => d >= dayOf(fromMs))

export const hasMarket = (s: AppState) => !!indexAt(s.market, clockNow())

/** Parse FRED's CSV ("observation_date,SP500" then "2026-12-03,7405.98"; holidays are "."). */
export function parseFredCsv(csv: string): [string, number][] {
  const out: [string, number][] = []
  for (const line of csv.split(/\r?\n/)) {
    const [d, v] = line.split(',')
    const n = Number(v)
    if (/^\d{4}-\d{2}-\d{2}$/.test(d ?? '') && n > 0) out.push([d, n])
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1))
}

export const daysBetween = (a: number, b: number) => Math.round((b - a) / DAY)
