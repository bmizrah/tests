/**
 * ♟️ Chess – full rules: castling, en passant, promotion, check, checkmate, stalemate, 50 moves, threefold
 * repetition and too little material. Squares 0..63: row 0 = rank 8 (black's side), column 0 = file a.
 * Pieces: 'PNBRQK' white, 'pnbrqk' black, '' empty. Moves as text: "e2e4", "e7e8q".
 * Computer: alpha-beta with piece-square tables, captures searched to the end, limited by time.
 */

export type Level = 'easy' | 'medium' | 'hard'
export type Board = string[]
export interface State { b: Board; white: boolean; castle: string; ep: number; half: number }
export interface Move { from: number; to: number; promo?: string; capture?: string; castle?: 'K' | 'Q'; ep?: boolean }

export const sqName = (i: number) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8))
export const sqIndex = (s: string) => (8 - Number(s[1])) * 8 + 'abcdefgh'.indexOf(s[0])
export const isWhite = (p: string) => p !== '' && p === p.toUpperCase()
const own = (p: string, white: boolean) => p !== '' && isWhite(p) === white

export function startState(): State {
  const back = 'rnbqkbnr'.split('')
  const b: Board = [...back, ...Array(8).fill('p'), ...Array(32).fill(''), ...Array(8).fill('P'), ...back.map((x) => x.toUpperCase())]
  return { b, white: true, castle: 'KQkq', ep: -1, half: 0 }
}

const N_OFF = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]
const K_OFF = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]]
const LINE = [[-1, 0], [1, 0], [0, -1], [0, 1]]

/** Is square sq attacked by the side `byWhite`? */
export function attacked(b: Board, sq: number, byWhite: boolean): boolean {
  const r = Math.floor(sq / 8), c = sq % 8
  const at = (rr: number, cc: number) => (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 ? b[rr * 8 + cc] : null)
  const pawn = byWhite ? 'P' : 'p', dir = byWhite ? 1 : -1 // a white pawn attacks from the row below
  if (at(r + dir, c - 1) === pawn || at(r + dir, c + 1) === pawn) return true
  const kn = byWhite ? 'N' : 'n', kg = byWhite ? 'K' : 'k'
  for (const [dr, dc] of N_OFF) if (at(r + dr, c + dc) === kn) return true
  for (const [dr, dc] of K_OFF) if (at(r + dr, c + dc) === kg) return true
  const slide = (dirs: number[][], pieces: string) => {
    for (const [dr, dc] of dirs) {
      let rr = r + dr, cc = c + dc
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        const p = b[rr * 8 + cc]
        if (p) { if (isWhite(p) === byWhite && pieces.includes(p.toLowerCase())) return true; break }
        rr += dr; cc += dc
      }
    }
    return false
  }
  return slide(DIAG, 'bq') || slide(LINE, 'rq')
}

export const kingSquare = (b: Board, white: boolean) => b.indexOf(white ? 'K' : 'k')
export const inCheck = (s: State) => attacked(s.b, kingSquare(s.b, s.white), !s.white)

function pseudo(s: State): Move[] {
  const { b, white } = s
  const out: Move[] = []
  for (let i = 0; i < 64; i++) {
    const p = b[i]
    if (!own(p, white)) continue
    const r = Math.floor(i / 8), c = i % 8
    const t = p.toLowerCase()
    const add = (to: number) => {
      const cap = b[to]
      if (t === 'p' && (to < 8 || to >= 56)) for (const pr of 'qrbn') out.push({ from: i, to, promo: pr, capture: cap || undefined })
      else out.push({ from: i, to, capture: cap || undefined })
    }
    if (t === 'p') {
      const dir = white ? -1 : 1, start = white ? 6 : 1
      const one = i + dir * 8
      if (one >= 0 && one < 64 && !b[one]) {
        add(one)
        if (r === start && !b[one + dir * 8]) out.push({ from: i, to: one + dir * 8 })
      }
      for (const dc of [-1, 1]) {
        const cc = c + dc, rr = r + dir
        if (cc < 0 || cc > 7 || rr < 0 || rr > 7) continue
        const to = rr * 8 + cc
        if (b[to] && !own(b[to], white)) add(to)
        else if (to === s.ep) out.push({ from: i, to, ep: true, capture: white ? 'p' : 'P' })
      }
    } else if (t === 'n' || t === 'k') {
      for (const [dr, dc] of t === 'n' ? N_OFF : K_OFF) {
        const rr = r + dr, cc = c + dc
        if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue
        const to = rr * 8 + cc
        if (!own(b[to], white)) add(to)
      }
      if (t === 'k') {
        const row = white ? 7 : 0, home = row * 8 + 4
        const can = (f: string) => s.castle.includes(white ? f : f.toLowerCase())
        if (i === home && !attacked(b, i, !white)) {
          if (can('K') && !b[home + 1] && !b[home + 2] && b[home + 3] === (white ? 'R' : 'r') && !attacked(b, home + 1, !white) && !attacked(b, home + 2, !white)) out.push({ from: i, to: home + 2, castle: 'K' })
          if (can('Q') && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === (white ? 'R' : 'r') && !attacked(b, home - 1, !white) && !attacked(b, home - 2, !white)) out.push({ from: i, to: home - 2, castle: 'Q' })
        }
      }
    } else {
      const dirs = t === 'b' ? DIAG : t === 'r' ? LINE : [...DIAG, ...LINE]
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const to = rr * 8 + cc
          if (own(b[to], white)) break
          add(to)
          if (b[to]) break
          rr += dr; cc += dc
        }
      }
    }
  }
  return out
}

export function makeMove(s: State, m: Move): State {
  const b = s.b.slice()
  const p = b[m.from]
  b[m.to] = m.promo ? (s.white ? m.promo.toUpperCase() : m.promo) : p
  b[m.from] = ''
  if (m.ep) b[m.to + (s.white ? 8 : -8)] = ''
  if (m.castle) {
    const row = s.white ? 7 : 0
    if (m.castle === 'K') { b[row * 8 + 5] = b[row * 8 + 7]; b[row * 8 + 7] = '' }
    else { b[row * 8 + 3] = b[row * 8]; b[row * 8] = '' }
  }
  let castle = s.castle
  const lose = (sq: number) => {
    if (sq === 60) castle = castle.replace(/[KQ]/g, '')
    if (sq === 4) castle = castle.replace(/[kq]/g, '')
    if (sq === 63) castle = castle.replace('K', '')
    if (sq === 56) castle = castle.replace('Q', '')
    if (sq === 7) castle = castle.replace('k', '')
    if (sq === 0) castle = castle.replace('q', '')
  }
  lose(m.from); lose(m.to)
  const pawn = p.toLowerCase() === 'p'
  const ep = pawn && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1
  return { b, white: !s.white, castle, ep, half: pawn || m.capture ? 0 : s.half + 1 }
}

export function legalMoves(s: State): Move[] {
  return pseudo(s).filter((m) => { const n = makeMove(s, m); return !attacked(n.b, kingSquare(n.b, s.white), !s.white) })
}

export const moveCode = (m: Move) => sqName(m.from) + sqName(m.to) + (m.promo ?? '')
const posKey = (s: State) => s.b.map((x) => x || '.').join('') + (s.white ? 'w' : 'b') + s.castle + s.ep

function tooLittle(b: Board) {
  const left = b.filter((p) => p && p.toLowerCase() !== 'k').map((p) => p.toLowerCase())
  return left.length === 0 || (left.length === 1 && (left[0] === 'b' || left[0] === 'n'))
}

export type End = 'mate' | 'stalemate' | 'fifty' | 'repeat' | 'material'

/** Where a position stands: who is to move, and whether the game ended (winner 0 = white). */
export function outcome(s: State, keys: string[]): { over: boolean; winner: 0 | 1 | null; end?: End } {
  if (!legalMoves(s).length) return inCheck(s) ? { over: true, winner: s.white ? 1 : 0, end: 'mate' } : { over: true, winner: null, end: 'stalemate' }
  if (s.half >= 100) return { over: true, winner: null, end: 'fifty' }
  if (tooLittle(s.b)) return { over: true, winner: null, end: 'material' }
  const k = keys[keys.length - 1]
  if (keys.filter((x) => x === k).length >= 3) return { over: true, winner: null, end: 'repeat' }
  return { over: false, winner: null }
}

/** Replay a game from its moves (null if one isn't legal). */
export function replay(moves: string[]) {
  let s = startState()
  const states: State[] = [s]
  const played: Move[] = []
  const keys = [posKey(s)]
  for (const code of moves) {
    if (typeof code !== 'string' || outcome(s, keys).over) return null
    const m = legalMoves(s).find((x) => moveCode(x) === code)
    if (!m) return null
    s = makeMove(s, m)
    states.push(s); played.push(m); keys.push(posKey(s))
  }
  return { state: s, states, played, ...outcome(s, keys) }
}

// ---------------- computer ----------------

const VAL: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
// piece-square tables, from white's side (row 0 = rank 8)
const PST: Record<string, number[]> = {
  p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  e: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
}

/** Score from the side to move's view. */
function evaluate(s: State): number {
  let score = 0, material = 0
  for (const p of s.b) if (p && p.toLowerCase() !== 'p' && p.toLowerCase() !== 'k') material += VAL[p.toLowerCase()]
  const endgame = material <= 2600
  for (let i = 0; i < 64; i++) {
    const p = s.b[i]
    if (!p) continue
    const t = p.toLowerCase()
    const w = isWhite(p)
    const idx = w ? i : (7 - Math.floor(i / 8)) * 8 + (i % 8)
    const v = VAL[t] + PST[t === 'k' && endgame ? 'e' : t][idx]
    score += w ? v : -v
  }
  return s.white ? score : -score
}

const order = (ms: Move[]) => ms
  .map((m) => ({ m, k: (m.capture ? 10 * VAL[m.capture.toLowerCase()] + 1000 : 0) + (m.promo === 'q' ? 900 : 0) }))
  .sort((a, b) => b.k - a.k).map((x) => x.m)

class Timeout extends Error {}

export function bestMove(s: State, level: Level): Move | null {
  const root = legalMoves(s)
  if (!root.length) return null
  if (level === 'easy' && Math.random() < 0.2) return root[Math.floor(Math.random() * root.length)]
  const limit = level === 'easy' ? 150 : level === 'medium' ? 700 : 1800
  const maxDepth = level === 'easy' ? 2 : level === 'medium' ? 4 : 6
  const deadline = Date.now() + limit
  let nodes = 0
  const MATE = 100000

  const quiesce = (st: State, alpha: number, beta: number, qd: number): number => {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw new Timeout()
    const stand = evaluate(st)
    if (stand >= beta) return beta
    if (stand > alpha) alpha = stand
    if (qd > 6) return alpha
    for (const m of order(pseudo(st).filter((x) => x.capture || x.promo))) {
      const n = makeMove(st, m)
      if (attacked(n.b, kingSquare(n.b, st.white), !st.white)) continue
      const v = -quiesce(n, -beta, -alpha, qd + 1)
      if (v >= beta) return beta
      if (v > alpha) alpha = v
    }
    return alpha
  }
  const search = (st: State, depth: number, alpha: number, beta: number, ply: number): number => {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw new Timeout()
    if (depth <= 0) return quiesce(st, alpha, beta, 0)
    const ms = legalMoves(st)
    if (!ms.length) return inCheck(st) ? -MATE + ply : 0
    if (st.half >= 100) return 0
    for (const m of order(ms)) {
      const v = -search(makeMove(st, m), depth - 1, -beta, -alpha, ply + 1)
      if (v >= beta) return beta
      if (v > alpha) alpha = v
    }
    return alpha
  }

  let best = order(root)
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      const scored: { m: Move; v: number }[] = []
      let alpha = -Infinity
      for (const m of best) {
        const v = -search(makeMove(s, m), depth - 1, -Infinity, -alpha, 1)
        scored.push({ m, v })
        if (v > alpha) alpha = v
      }
      scored.sort((a, b) => b.v - a.v)
      if (level === 'easy') {
        const top = scored.filter((x) => x.v >= scored[0].v - 120)
        return top[Math.floor(Math.random() * top.length)].m
      }
      best = scored.map((x) => x.m)
      if (scored[0].v > MATE / 2) break
    } catch (e) {
      if (e instanceof Timeout) break
      throw e
    }
  }
  return best[0]
}
