/**
 * ⚪⚫ Checkers (דמקה) on 8×8, as commonly played in Israel:
 * men move one step diagonally forward and capture forward – backward only to continue a jump sequence that started forward –
 * captures are mandatory,
 * a jump sequence continues while possible, a man that ends on the far row becomes a king,
 * and kings "fly" (move and capture along a whole diagonal). Each rule can be switched off.
 * Pure logic + a computer player (alpha-beta, iterative deepening, limited by time).
 */

export type Side = 1 | -1 // 1 = light (bottom, moves up, starts), -1 = dark (top, moves down)
export interface Piece { id: number; side: Side; king: boolean }
/** board[row][col], row 0 = top. Only dark squares ((r + c) odd) are used. */
export type Board = (Piece | null)[][]
export type Level = 'easy' | 'medium' | 'hard'
export interface Rules { mustCapture: boolean; flyingKings: boolean; menCaptureBack: boolean }
export const DEFAULT_RULES: Rules = { mustCapture: true, flyingKings: true, menCaptureBack: true }

export type Sq = [number, number]
export interface Move { from: Sq; path: Sq[]; captured: Sq[] }

export const N = 8
const inside = (r: number, c: number) => r >= 0 && r < N && c >= 0 && c < N
const DIAG: Sq[] = [[-1, -1], [-1, 1], [1, -1], [1, 1]]

export function startBoard(): Board {
  let id = 0
  return Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => {
    if ((r + c) % 2 === 0) return null
    if (r < 3) return { id: id++, side: -1 as Side, king: false }
    if (r > 4) return { id: id++, side: 1 as Side, king: false }
    return null
  }))
}

const forward = (s: Side) => (s === 1 ? -1 : 1)

/** Every capture sequence for the piece on (r, c) – only complete ones (you can't stop in the middle). */
function captures(b: Board, r: number, c: number, rules: Rules): Move[] {
  const p = b[r][c]!
  const out: Move[] = []
  const walk = (cr: number, cc: number, path: Sq[], taken: Sq[]) => {
    let extended = false
    for (const [dr, dc] of DIAG) {
      // A man starts capturing forward; backward only to continue a sequence (and only with that rule on).
      if (!p.king && dr !== forward(p.side) && (!taken.length || !rules.menCaptureBack)) continue
      const long = p.king && rules.flyingKings
      // Find the first piece along this diagonal (adjacent only for men / short kings).
      let er = cr + dr, ec = cc + dc
      if (long) while (inside(er, ec) && !(b[er][ec] && !(er === r && ec === c))) { er += dr; ec += dc }
      if (!inside(er, ec)) continue
      const e = b[er][ec]
      if (!e || (er === r && ec === c) || e.side === p.side || taken.some(([tr, tc]) => tr === er && tc === ec)) continue
      // Landing squares beyond it.
      let lr = er + dr, lc = ec + dc
      while (inside(lr, lc) && (!b[lr][lc] || (lr === r && lc === c))) {
        extended = true
        walk(lr, lc, [...path, [lr, lc]], [...taken, [er, ec]])
        if (!long) break
        lr += dr; lc += dc
      }
    }
    if (!extended && taken.length) out.push({ from: [r, c], path, captured: taken })
  }
  walk(r, c, [], [])
  return out
}

function steps(b: Board, r: number, c: number, rules: Rules): Move[] {
  const p = b[r][c]!
  const out: Move[] = []
  for (const [dr, dc] of DIAG) {
    if (!p.king && dr !== forward(p.side)) continue
    let nr = r + dr, nc = c + dc
    while (inside(nr, nc) && !b[nr][nc]) {
      out.push({ from: [r, c], path: [[nr, nc]], captured: [] })
      if (!p.king || !rules.flyingKings) break
      nr += dr; nc += dc
    }
  }
  return out
}

/** Legal moves for a side. With mandatory capture, only captures when there is one. */
export function legalMoves(b: Board, side: Side, rules: Rules): Move[] {
  const caps: Move[] = [], quiet: Move[] = []
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (b[r][c]?.side !== side) continue
    caps.push(...captures(b, r, c, rules))
    quiet.push(...steps(b, r, c, rules))
  }
  if (caps.length && rules.mustCapture) return caps
  return [...caps, ...quiet]
}

export function applyMove(b: Board, m: Move): Board {
  const next = b.map((row) => row.slice())
  const [fr, fc] = m.from
  const p = next[fr][fc]!
  next[fr][fc] = null
  for (const [r, c] of m.captured) next[r][c] = null
  const [tr, tc] = m.path[m.path.length - 1]
  const promote = !p.king && ((p.side === 1 && tr === 0) || (p.side === -1 && tr === N - 1))
  next[tr][tc] = promote ? { ...p, king: true } : p
  return next
}

export const count = (b: Board, side: Side) => b.flat().filter((p) => p?.side === side).length

// ---------------- computer player ----------------

function evaluate(b: Board, side: Side, rules: Rules): number {
  const king = rules.flyingKings ? 330 : 170
  let s = 0
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const p = b[r][c]
    if (!p) continue
    let v = p.king ? king : 100
    if (!p.king) v += (p.side === 1 ? 7 - r : r) * 4 // closer to becoming a king
    if (c >= 2 && c <= 5 && r >= 2 && r <= 5) v += 6 // centre
    if (!p.king && ((p.side === 1 && r === 7) || (p.side === -1 && r === 0))) v += 8 // back row guards
    s += p.side === side ? v : -v
  }
  return s
}

class Timeout extends Error {}
const WIN = 1_000_000

function negamax(b: Board, depth: number, alpha: number, beta: number, side: Side, rules: Rules, deadline: number, ply: number): number {
  if (performance.now() > deadline) throw new Timeout()
  const moves = legalMoves(b, side, rules)
  if (!moves.length) return -(WIN - ply)
  // Don't stop the search in the middle of an exchange.
  if (depth <= 0 && !moves[0].captured.length) return evaluate(b, side, rules)
  if (depth <= -6) return evaluate(b, side, rules)
  moves.sort((a, z) => z.captured.length - a.captured.length)
  let best = -Infinity
  for (const m of moves) {
    const v = -negamax(applyMove(b, m), depth - 1, -beta, -alpha, (-side) as Side, rules, deadline, ply + 1)
    if (v > best) best = v
    if (v > alpha) alpha = v
    if (alpha >= beta) break
  }
  return best
}

export function bestMove(b: Board, side: Side, rules: Rules, level: Level): Move | null {
  const moves = legalMoves(b, side, rules)
  if (!moves.length) return null
  if (moves.length === 1) return moves[0]
  if (level === 'easy' && Math.random() < 0.4) return moves[Math.floor(Math.random() * moves.length)]
  const budget = level === 'easy' ? 60 : level === 'medium' ? 300 : 1200
  const maxDepth = level === 'easy' ? 1 : level === 'medium' ? 3 : 30
  const deadline = performance.now() + budget
  let choice = moves[0]
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      let best = -Infinity, bestMove = choice
      for (const m of [choice, ...moves.filter((x) => x !== choice)]) {
        const v = -negamax(applyMove(b, m), depth - 1, -Infinity, -best, (-side) as Side, rules, deadline, 1)
        // A little variety between equal moves, so games aren't always the same.
        if (v > best || (v === best && Math.random() < 0.3)) { best = v; bestMove = m }
      }
      choice = bestMove
      if (best >= WIN - 100) break
    } catch (e) {
      if (e instanceof Timeout) break
      throw e
    }
  }
  return choice
}
