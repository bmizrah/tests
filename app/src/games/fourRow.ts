/**
 * 🔴🟡 Four in a row: 7 columns × 6 rows, discs fall to the lowest free cell, four in a line wins.
 * Pure logic + a computer player (alpha-beta search with iterative deepening, limited by time).
 */

export const COLS = 7
export const ROWS = 6
export type Disc = 0 | 1 | 2
/** board[row][col], row 0 = top. */
export type Board = Disc[][]
export type Level = 'easy' | 'medium' | 'hard'

export const emptyBoard = (): Board => Array.from({ length: ROWS }, () => Array<Disc>(COLS).fill(0))

/** The row a disc dropped in this column lands on, or -1 when the column is full. */
export function landingRow(b: Board, col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) if (!b[r][col]) return r
  return -1
}

export function drop(b: Board, col: number, p: 1 | 2): Board {
  const r = landingRow(b, col)
  if (r < 0) return b
  const next = b.map((row) => row.slice())
  next[r][col] = p
  return next
}

export const validCols = (b: Board) => Array.from({ length: COLS }, (_, c) => c).filter((c) => !b[0][c])
export const isFull = (b: Board) => validCols(b).length === 0

const DIRS: [number, number][] = [[0, 1], [1, 0], [1, 1], [1, -1]]

/** The four winning cells, if someone has four in a row. */
export function winLine(b: Board): { p: 1 | 2; cells: [number, number][] } | null {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = b[r][c]
      if (!p) continue
      for (const [dr, dc] of DIRS) {
        const cells: [number, number][] = [[r, c]]
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k, cc = c + dc * k
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || b[rr][cc] !== p) break
          cells.push([rr, cc])
        }
        if (cells.length === 4) return { p, cells }
      }
    }
  }
  return null
}

// ---------------- computer player ----------------

/** All 69 lines of four cells – scored for the evaluation. */
const WINDOWS: [number, number][][] = (() => {
  const out: [number, number][][] = []
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [dr, dc] of DIRS) {
    const w: [number, number][] = []
    for (let k = 0; k < 4; k++) w.push([r + dr * k, c + dc * k])
    if (w.every(([rr, cc]) => rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS)) out.push(w)
  }
  return out
})()

function evaluate(b: Board, me: 1 | 2): number {
  const you = me === 1 ? 2 : 1
  let s = 0
  for (let r = 0; r < ROWS; r++) { if (b[r][3] === me) s += 4; else if (b[r][3] === you) s -= 4 }
  for (const w of WINDOWS) {
    let m = 0, y = 0
    for (const [r, c] of w) { const v = b[r][c]; if (v === me) m++; else if (v === you) y++ }
    if (m && y) continue
    if (m === 3) s += 50; else if (m === 2) s += 6
    if (y === 3) s -= 60; else if (y === 2) s -= 6
  }
  return s
}

const ORDER = [3, 2, 4, 1, 5, 0, 6]
const WIN = 1_000_000

class Timeout extends Error {}

function negamax(b: Board, depth: number, alpha: number, beta: number, p: 1 | 2, deadline: number, ply: number): number {
  if (performance.now() > deadline) throw new Timeout()
  const w = winLine(b)
  if (w) return w.p === p ? WIN - ply : -(WIN - ply)
  if (isFull(b)) return 0
  if (depth === 0) return evaluate(b, p)
  const other = p === 1 ? 2 : 1
  let best = -Infinity
  for (const c of ORDER) {
    if (b[0][c]) continue
    const v = -negamax(drop(b, c, p), depth - 1, -beta, -alpha, other, deadline, ply + 1)
    if (v > best) best = v
    if (v > alpha) alpha = v
    if (alpha >= beta) break
  }
  return best
}

/** The computer's column. Easy makes mistakes on purpose; hard searches as deep as it can in about a second. */
export function bestMove(b: Board, p: 1 | 2, level: Level): number {
  const cols = validCols(b)
  if (cols.length === 1) return cols[0]
  const other = p === 1 ? 2 : 1
  // Always take a win; easy doesn't always see the need to block.
  for (const c of cols) if (winLine(drop(b, c, p))?.p === p) return c
  if (level === 'easy' && Math.random() < 0.45) return cols[Math.floor(Math.random() * cols.length)]
  for (const c of cols) if (winLine(drop(b, c, other))?.p === other) return c
  const budget = level === 'easy' ? 40 : level === 'medium' ? 250 : 1100
  const maxDepth = level === 'easy' ? 2 : level === 'medium' ? 4 : 42
  const deadline = performance.now() + budget
  let choice = ORDER.find((c) => cols.includes(c))!
  for (let depth = 1; depth <= maxDepth; depth++) {
    try {
      let best = -Infinity, bestCol = choice
      for (const c of [choice, ...ORDER.filter((x) => x !== choice)]) {
        if (!cols.includes(c)) continue
        const v = -negamax(drop(b, c, p), depth - 1, -Infinity, -best, other, deadline, 1)
        if (v > best) { best = v; bestCol = c }
      }
      choice = bestCol
      if (best >= WIN - 50) break
    } catch (e) {
      if (e instanceof Timeout) break
      throw e
    }
  }
  return choice
}
