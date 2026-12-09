/**
 * ⚫⚪ Reversi on 8×8: place a disc so it closes a straight line of the opponent's discs – they all flip.
 * A player with no legal move passes; when neither can move, the one with more discs wins.
 * Pure logic + a computer player (alpha-beta with position weights and mobility, limited by time).
 */

export type Disc = 0 | 1 | 2 // 1 = dark (moves first), 2 = light
export type Board = Disc[]
export type Level = 'easy' | 'medium' | 'hard'
export const N = 8

export function startBoard(): Board {
  const b = Array<Disc>(64).fill(0)
  b[27] = 2; b[36] = 2; b[28] = 1; b[35] = 1
  return b
}

const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]

/** The discs that would flip if p plays at i. */
export function flips(b: Board, i: number, p: 1 | 2): number[] {
  if (b[i]) return []
  const r0 = Math.floor(i / N), c0 = i % N, o = p === 1 ? 2 : 1
  const out: number[] = []
  for (const [dr, dc] of DIRS) {
    const line: number[] = []
    let r = r0 + dr, c = c0 + dc
    while (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === o) { line.push(r * N + c); r += dr; c += dc }
    if (line.length && r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === p) out.push(...line)
  }
  return out
}

export const legalMoves = (b: Board, p: 1 | 2) => Array.from({ length: 64 }, (_, i) => i).filter((i) => flips(b, i, p).length > 0)

export function apply(b: Board, i: number, p: 1 | 2): Board {
  const next = b.slice()
  next[i] = p
  for (const f of flips(b, i, p)) next[f] = p
  return next
}

export const countOf = (b: Board, p: 1 | 2) => b.filter((x) => x === p).length

/** Who plays after p: the other one, unless they must pass. null = the game is over. */
export function nextPlayer(b: Board, justPlayed: 1 | 2): 1 | 2 | null {
  const o = justPlayed === 1 ? 2 : 1
  if (legalMoves(b, o).length) return o
  if (legalMoves(b, justPlayed).length) return justPlayed
  return null
}

/** Replay a game (moves = squares; passes are automatic). null if a move isn't legal. */
export function replay(moves: number[]) {
  let b = startBoard()
  let turn: 1 | 2 | null = 1
  const boards: Board[] = [b]
  const passes: boolean[] = []
  for (const m of moves) {
    if (turn === null || !Number.isInteger(m) || !flips(b, m, turn).length) return null
    b = apply(b, m, turn)
    const next: 1 | 2 | null = nextPlayer(b, turn)
    passes.push(next === turn)
    turn = next
    boards.push(b)
  }
  const d = countOf(b, 1), l = countOf(b, 2)
  const over = turn === null
  return { board: b, boards, turn, passes, over, winner: over ? (d > l ? 0 : l > d ? 1 : null) as 0 | 1 | null : null, score: [d, l] as [number, number] }
}

// ---------------- computer player ----------------

const W = [
  120, -20, 20, 5, 5, 20, -20, 120,
  -20, -40, -5, -5, -5, -5, -40, -20,
  20, -5, 15, 3, 3, 15, -5, 20,
  5, -5, 3, 3, 3, 3, -5, 5,
  5, -5, 3, 3, 3, 3, -5, 5,
  20, -5, 15, 3, 3, 15, -5, 20,
  -20, -40, -5, -5, -5, -5, -40, -20,
  120, -20, 20, 5, 5, 20, -20, 120,
]

function evaluate(b: Board, p: 1 | 2): number {
  const o = p === 1 ? 2 : 1
  let s = 0, empties = 0
  for (let i = 0; i < 64; i++) { if (b[i] === p) s += W[i]; else if (b[i] === o) s -= W[i]; else empties++ }
  if (empties < 12) s += (countOf(b, p) - countOf(b, o)) * 8 // the end: discs count
  return s + (legalMoves(b, p).length - legalMoves(b, o).length) * 6
}

class Timeout extends Error {}

function search(b: Board, p: 1 | 2, depth: number, alpha: number, beta: number, deadline: number): number {
  if (performance.now() > deadline) throw new Timeout()
  const o = p === 1 ? 2 : 1
  const moves = legalMoves(b, p)
  if (!moves.length) {
    if (!legalMoves(b, o).length) { const d = countOf(b, p) - countOf(b, o); return d > 0 ? 100000 + d : d < 0 ? -100000 + d : 0 }
    return -search(b, o, depth, -beta, -alpha, deadline)
  }
  if (depth === 0) return evaluate(b, p)
  moves.sort((x, y) => W[y] - W[x])
  let best = -Infinity
  for (const m of moves) {
    const v = -search(apply(b, m, p), o, depth - 1, -beta, -alpha, deadline)
    if (v > best) best = v
    if (v > alpha) alpha = v
    if (alpha >= beta) break
  }
  return best
}

export function bestMove(b: Board, p: 1 | 2, level: Level): number | null {
  const moves = legalMoves(b, p)
  if (!moves.length) return null
  if (level === 'easy' && Math.random() < 0.5) return moves[Math.floor(Math.random() * moves.length)]
  const o = p === 1 ? 2 : 1
  const budget = level === 'easy' ? 40 : level === 'medium' ? 250 : 1100
  const maxDepth = level === 'easy' ? 1 : level === 'medium' ? 3 : 20
  const deadline = performance.now() + budget
  let choice = moves.slice().sort((x, y) => W[y] - W[x])[0]
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      let best = -Infinity, pick = choice
      for (const m of [choice, ...moves.filter((x) => x !== choice)]) {
        const v = -search(apply(b, m, p), o, depth - 1, -Infinity, -best, deadline)
        if (v > best || (v === best && Math.random() < 0.3)) { best = v; pick = m }
      }
      choice = pick
    } catch (e) {
      if (e instanceof Timeout) break
      throw e
    }
  }
  return choice
}
