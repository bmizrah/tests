/**
 * 🎲 Backgammon (שש בש): 15 checkers each on 24 points. Player 0 moves from point 23 down to 0 (home = 0–5),
 * player 1 from 0 up to 23 (home = 18–23). A single checker (a blot) can be hit → to the bar, and must come back in
 * before anything else moves. All home → bear off; first to bear off all 15 wins.
 * Rules: you must use as many dice as you can; if only one die can be used, the larger one when possible.
 * The dice come from the match seed and the turn number – the same on both phones and on the server.
 */
import { rng } from './rng'

export type Level = 'easy' | 'medium' | 'hard'
export type Side = 0 | 1
/** pts[i] > 0 = player 0's checkers, < 0 = player 1's. */
export interface Pos { pts: number[]; bar: [number, number]; off: [number, number] }
export type From = number | 'bar'
export type To = number | 'off'
export interface Step { from: From; to: To; die: number }

export function startPos(): Pos {
  const pts = Array<number>(24).fill(0)
  pts[23] = 2; pts[12] = 5; pts[7] = 3; pts[5] = 5
  pts[0] = -2; pts[11] = -5; pts[16] = -3; pts[18] = -5
  return { pts, bar: [0, 0], off: [0, 0] }
}

export function rollDice(seed: string, turn: number): [number, number] {
  const r = rng(`${seed}:${turn}`)
  return [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)]
}
export const diceList = (d: [number, number]) => (d[0] === d[1] ? [d[0], d[0], d[0], d[0]] : [d[0], d[1]])

const mine = (p: Side, v: number) => (p === 0 ? v > 0 : v < 0)
const countAt = (p: Side, v: number) => (mine(p, v) ? Math.abs(v) : 0)
const theirs = (p: Side, v: number) => (p === 0 ? (v < 0 ? -v : 0) : (v > 0 ? v : 0))
export const isHome = (p: Side, i: number) => (p === 0 ? i <= 5 : i >= 18)
export const entryPoint = (p: Side, die: number) => (p === 0 ? 24 - die : die - 1)

function allHome(pos: Pos, p: Side) {
  if (pos.bar[p]) return false
  for (let i = 0; i < 24; i++) if (countAt(p, pos.pts[i]) && !isHome(p, i)) return false
  return true
}

/** The single moves one die allows. */
export function stepsFor(pos: Pos, p: Side, die: number): Step[] {
  const open = (t: number) => theirs(p, pos.pts[t]) <= 1
  if (pos.bar[p]) { const t = entryPoint(p, die); return open(t) ? [{ from: 'bar', to: t, die }] : [] }
  const out: Step[] = []
  const home = allHome(pos, p)
  for (let i = 0; i < 24; i++) {
    if (!countAt(p, pos.pts[i])) continue
    const t = p === 0 ? i - die : i + die
    if (t >= 0 && t < 24) { if (open(t)) out.push({ from: i, to: t, die }); continue }
    if (!home) continue
    const exact = p === 0 ? t === -1 : t === 24
    // a bigger die may bear off only the checker farthest from the end
    const farther = p === 0 ? pos.pts.slice(i + 1, 6).some((v) => countAt(0, v)) : pos.pts.slice(18, i).some((v) => countAt(1, v))
    if (exact || !farther) out.push({ from: i, to: 'off', die })
  }
  return out
}

export function applyStep(pos: Pos, p: Side, s: Step): Pos {
  const pts = pos.pts.slice()
  const bar: [number, number] = [pos.bar[0], pos.bar[1]]
  const off: [number, number] = [pos.off[0], pos.off[1]]
  const one = p === 0 ? 1 : -1
  if (s.from === 'bar') bar[p]--
  else pts[s.from] -= one
  if (s.to === 'off') off[p]++
  else {
    if (theirs(p, pts[s.to]) === 1) { pts[s.to] = 0; bar[p === 0 ? 1 : 0]++ } // hit!
    pts[s.to] += one
  }
  return { pts, bar, off }
}

const key = (pos: Pos) => `${pos.pts.join(',')}|${pos.bar}|${pos.off}`
const without = (dice: number[], d: number) => { const i = dice.indexOf(d); return [...dice.slice(0, i), ...dice.slice(i + 1)] }

/** The most dice that can still be used from here. */
function maxUse(pos: Pos, p: Side, dice: number[], memo: Map<string, number>): number {
  if (!dice.length) return 0
  const k = key(pos) + '#' + dice.join('')
  const m = memo.get(k)
  if (m !== undefined) return m
  let best = 0
  for (const d of new Set(dice)) {
    for (const s of stepsFor(pos, p, d)) {
      best = Math.max(best, 1 + maxUse(applyStep(pos, p, s), p, without(dice, d), memo))
      if (best === dice.length) break
    }
    if (best === dice.length) break
  }
  memo.set(k, best)
  return best
}

/**
 * The moves allowed now, in the middle of a turn: `dice` = dice still left, `used` = how many were used already,
 * `total` = the most that can be used this turn (from the start of the turn).
 */
export function legalSteps(pos: Pos, p: Side, dice: number[], startDice?: number[]): Step[] {
  const memo = new Map<string, number>()
  const need = maxUse(pos, p, dice, memo)
  if (!need) return []
  let steps: Step[] = []
  for (const d of new Set(dice)) for (const s of stepsFor(pos, p, d)) if (1 + maxUse(applyStep(pos, p, s), p, without(dice, d), memo) === need) steps.push(s)
  // only one die can be used (two different dice) → the larger one, if it can
  const start = startDice ?? dice
  if (need === 1 && start.length === 2 && dice.length === 2 && start[0] !== start[1]) {
    const big = Math.max(...dice)
    if (steps.some((s) => s.die === big)) steps = steps.filter((s) => s.die === big)
  }
  return steps
}

export const stepCode = (s: Step) => `${s.from === 'bar' ? 'b' : s.from}/${s.to === 'off' ? 'o' : s.to}`
export const turnCode = (steps: Step[]) => steps.map(stepCode).join(',')
const sameStep = (s: Step, code: string) => stepCode(s) === code

/** Play a whole turn from its code; null if it isn't legal (or doesn't use all the dice it could). */
export function playTurn(pos: Pos, p: Side, d: [number, number], code: string): { pos: Pos; steps: Step[] } | null {
  let dice = diceList(d)
  const start = dice
  const steps: Step[] = []
  const parts = code ? code.split(',') : []
  for (const part of parts) {
    const s = legalSteps(pos, p, dice, start).find((x) => sameStep(x, part))
    if (!s) return null
    pos = applyStep(pos, p, s)
    dice = without(dice, s.die)
    steps.push(s)
  }
  if (legalSteps(pos, p, dice, start).length) return null // could still play more
  return { pos, steps }
}

export type TurnLog = { p: Side; dice: [number, number]; steps: Step[] | null }

/** Replay a game: moves = one code per turn (turns with no possible move pass by themselves). */
export function replay(seed: string, moves: string[]) {
  let pos = startPos()
  let t = 0
  let mi = 0
  const log: TurnLog[] = []
  const positions: Pos[] = [pos]
  let winner: Side | null = null
  for (let guard = 0; guard < 3000; guard++) {
    if (pos.off[0] === 15 || pos.off[1] === 15) { winner = pos.off[0] === 15 ? 0 : 1; break }
    const p = (t % 2) as Side
    const d = rollDice(seed, t)
    if (!legalSteps(pos, p, diceList(d)).length) { log.push({ p, dice: d, steps: null }); t++; continue }
    if (mi >= moves.length) break
    const r = typeof moves[mi] === 'string' ? playTurn(pos, p, d, moves[mi]) : null
    if (!r) return null
    pos = r.pos
    positions.push(pos)
    log.push({ p, dice: d, steps: r.steps })
    mi++; t++
  }
  if (mi < moves.length) return null // moves after the end
  const over = winner !== null
  return { pos, turn: (t % 2) as Side, dice: rollDice(seed, t), turnNo: t, log, positions, over, winner }
}

// ---------------- computer ----------------

const pipOf = (pos: Pos, p: Side) => {
  let s = pos.bar[p] * 25
  for (let i = 0; i < 24; i++) s += countAt(p, pos.pts[i]) * (p === 0 ? i + 1 : 24 - i)
  return s
}

function evaluate(pos: Pos, p: Side, hard: boolean): number {
  const o: Side = p === 0 ? 1 : 0
  let score = (pipOf(pos, o) - pipOf(pos, p)) + pos.off[p] * 2
  // still in contact? (some checker of mine behind some of theirs)
  let myBack = -1, theirBack = 24
  for (let i = 0; i < 24; i++) {
    const v = pos.pts[i]
    const rel = p === 0 ? 23 - i : i // distance travelled for me
    if (countAt(p, v)) myBack = myBack < 0 ? rel : Math.min(myBack, rel)
    if (countAt(o, v)) theirBack = Math.min(theirBack, 23 - rel)
  }
  const contact = pos.bar[0] || pos.bar[1] || (myBack >= 0 && myBack < 24 - theirBack)
  if (!contact) return score * 2 + pos.off[p] * 6
  let run = 0
  for (let i = 0; i < 24; i++) {
    const n = countAt(p, pos.pts[i])
    if (n >= 2) { score += isHome(p, i) ? 4 : 2; run++; if (run >= 2) score += run * (hard ? 2.5 : 1.5) } else run = 0
    if (n === 1) {
      // how many of their checkers can reach this blot with one or two dice
      let shots = pos.bar[o] && (p === 0 ? i <= 11 : i >= 12) ? 2 : 0
      for (let j = 0; j < 24; j++) {
        if (!countAt(o, pos.pts[j])) continue
        const dist = o === 0 ? j - i : i - j
        if (dist > 0 && dist <= 6) shots += 3
        else if (dist > 6 && dist <= 12) shots += 1
      }
      const travelled = p === 0 ? 24 - i : i + 1
      score -= Math.min(shots, 8) * (hard ? 1.1 : 0.8) * (1 + travelled / 12)
    }
  }
  score += pos.bar[o] * (hard ? 9 : 6)
  return score
}

/** All different end positions of a turn, each with one way to get there. */
export function turnOptions(pos: Pos, p: Side, d: [number, number]): { pos: Pos; steps: Step[] }[] {
  const start = diceList(d)
  const out = new Map<string, { pos: Pos; steps: Step[] }>()
  const seen = new Set<string>()
  const walk = (cur: Pos, dice: number[], steps: Step[]) => {
    const k = key(cur) + '#' + dice.join('')
    if (seen.has(k)) return
    seen.add(k)
    const next = legalSteps(cur, p, dice, start)
    if (!next.length) { const kk = key(cur); if (!out.has(kk)) out.set(kk, { pos: cur, steps }); return }
    for (const s of next) walk(applyStep(cur, p, s), without(dice, s.die), [...steps, s])
  }
  walk(pos, start, [])
  return [...out.values()]
}

export function bestTurn(pos: Pos, p: Side, d: [number, number], level: Level): Step[] {
  const opts = turnOptions(pos, p, d)
  if (opts.length <= 1) return opts[0]?.steps ?? []
  if (level === 'easy' && Math.random() < 0.35) return opts[Math.floor(Math.random() * opts.length)].steps
  const scored = opts.map((o) => ({ ...o, v: evaluate(o.pos, p, level === 'hard') + (level === 'easy' ? Math.random() * 18 : 0) }))
  scored.sort((a, b) => b.v - a.v)
  return scored[0].steps
}

export const pips = pipOf
