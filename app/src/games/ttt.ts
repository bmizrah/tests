/** ⭕❌ Tic-tac-toe: 3×3, three in a line wins. Pure logic + a computer player (full search; easier levels slip on purpose). */

export type Mark = 0 | 1 | 2 // 1 = ❌ (moves first), 2 = ⭕
export type Board = Mark[]
export type Level = 'easy' | 'medium' | 'hard'

export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
export const emptyBoard = (): Board => Array<Mark>(9).fill(0)

export function winLine(b: Board): { p: 1 | 2; line: number[] } | null {
  for (const line of LINES) {
    const p = b[line[0]]
    if (p && p === b[line[1]] && p === b[line[2]]) return { p, line }
  }
  return null
}
export const isFull = (b: Board) => b.every(Boolean)
export const free = (b: Board) => b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0)

/** The position after these moves (null if a move isn't legal). */
export function replay(moves: number[]) {
  const b = emptyBoard()
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i]
    if (!Number.isInteger(m) || m < 0 || m > 8 || b[m] || winLine(b)) return null
    b[m] = ((i % 2) + 1) as 1 | 2
  }
  const win = winLine(b)
  return { board: b, win, over: !!win || isFull(b), winner: win ? ((win.p - 1) as 0 | 1) : null }
}

function score(b: Board, p: 1 | 2, depth: number): number {
  const w = winLine(b)
  if (w) return w.p === p ? 10 - depth : depth - 10
  if (isFull(b)) return 0
  const other = p === 1 ? 2 : 1
  let best = -Infinity
  for (const i of free(b)) {
    b[i] = p
    best = Math.max(best, -score(b, other, depth + 1))
    b[i] = 0
  }
  return best
}

export function bestMove(board: Board, p: 1 | 2, level: Level): number {
  const b = board.slice()
  const options = free(b)
  const other = p === 1 ? 2 : 1
  const wins = (who: 1 | 2) => options.find((i) => { b[i] = who; const w = winLine(b)?.p === who; b[i] = 0; return w })
  const win = wins(p)
  if (win !== undefined) return win
  const slip = level === 'easy' ? 0.55 : level === 'medium' ? 0.2 : 0
  if (Math.random() < slip) return options[Math.floor(Math.random() * options.length)]
  const block = wins(other)
  if (block !== undefined) return block
  let best = -Infinity, choice: number[] = []
  for (const i of options) {
    b[i] = p
    const v = -score(b, other, 1)
    b[i] = 0
    if (v > best) { best = v; choice = [i] } else if (v === best) choice.push(i)
  }
  return choice[Math.floor(Math.random() * choice.length)]
}
