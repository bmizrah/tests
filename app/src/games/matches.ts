/**
 * 📱 Games between two phones: a match lives in the shared family state (`state.matches`), every move goes
 * through the server, which replays the game and accepts only legal moves. Shared by browser and server.
 */
import * as C from './checkers'
import * as F from './fourRow'
import * as T from './ttt'
import * as R from './reversi'
import * as S from './ships'
import * as M from './memory'
import * as B from './bulls'
import * as W from './word'
import * as BG from './backgammon'
import * as CH from './chess'
import type { Match } from '../types'

export type GameId = Match['game']
export const GAME_TITLE: Record<GameId, string> = { checkers: 'דמקה', fourRow: 'ארבע בשורה', ttt: 'איקס-עיגול', reversi: 'רברסי', ships: 'צוללות', memory: 'זיכרון', bulls: 'בול פגיעה', word: 'נחש את המילה', backgammon: 'שש בש', chess: 'שחמט' }
export const GAME_IDS = Object.keys(GAME_TITLE) as GameId[]
/** Moves are text in these games, numbers in the rest. */
export const TEXT_MOVES: GameId[] = ['checkers', 'chess', 'backgammon', 'bulls', 'word']
/** Games where each player first hides something (a fleet / a code / a word). */
export const SETUP_GAMES: GameId[] = ['ships', 'bulls', 'word']

// ---- checkers moves as text: "r,c;r,c;r,c" (from, then every landing square) ----
export const encodeMove = (m: C.Move) => [m.from, ...m.path].map(([r, c]) => `${r},${c}`).join(';')
const sqs = (s: string) => s.split(';').map((x) => x.split(',').map(Number) as C.Sq)

/** The checkers position after these moves (null if one of them isn't legal), and whose turn it is. */
export function replayCheckers(moves: string[], rules: C.Rules) {
  let board = C.startBoard(), side: C.Side = 1, quiet = 0
  const boards: C.Board[] = [board]
  const decoded: C.Move[] = []
  for (const code of moves) {
    const want = sqs(code)
    const m = C.legalMoves(board, side, rules).find((x) => [x.from, ...x.path].length === want.length && [x.from, ...x.path].every(([r, c], i) => r === want[i][0] && c === want[i][1]))
    if (!m) return null
    const king = board[m.from[0]][m.from[1]]!.king
    quiet = m.captured.length || !king ? 0 : quiet + 1
    board = C.applyMove(board, m)
    side = (-side) as C.Side
    boards.push(board)
    decoded.push(m)
  }
  const legal = C.legalMoves(board, side, rules)
  const draw = quiet >= 40
  const over = !legal.length || draw
  // winner: 0 = the player who moved first
  const winner: 0 | 1 | null = draw || !over ? null : side === 1 ? 1 : 0
  return { board, side, quiet, boards, decoded, over, winner }
}

export function replayFourRow(moves: number[]) {
  let board = F.emptyBoard()
  for (let i = 0; i < moves.length; i++) {
    const c = moves[i]
    if (!Number.isInteger(c) || c < 0 || c >= F.COLS || F.landingRow(board, c) < 0 || F.winLine(board)) return null
    board = F.drop(board, c, ((i % 2) + 1) as 1 | 2)
  }
  const win = F.winLine(board)
  const over = !!win || F.isFull(board)
  return { board, win, over, winner: win ? ((win.p - 1) as 0 | 1) : null }
}

/** Is it over, and who won – straight from the moves. */
export function matchOutcome(m: Match): { over: boolean; winner: 0 | 1 | null } | null {
  if (m.game === 'ttt') return T.replay(m.moves as number[])
  if (m.game === 'memory') return M.replay(M.deal(m.level ?? 'medium', m.seed ?? m.id), m.moves as number[])
  if (m.game === 'chess') return CH.replay(m.moves as string[])
  if (m.game === 'backgammon') return BG.replay(m.seed ?? m.id, m.moves as string[])
  if (m.game === 'bulls' || m.game === 'word') {
    const s = secretsOf(m)
    if (!s) return m.moves.length ? null : { over: false, winner: null }
    return m.game === 'bulls' ? B.replay(s, m.moves as string[]) : W.replay(wordsToGuess(s), m.moves as string[])
  }
  if (m.game === 'reversi') return R.replay(m.moves as number[])
  if (m.game === 'ships') {
    const f = shipsFleets(m)
    if (!f) return m.moves.length ? null : { over: false, winner: null }
    return S.replay(f, m.moves as number[])
  }
  if (m.game === 'fourRow') {
    const r = replayFourRow(m.moves as number[])
    return r && { over: r.over, winner: r.winner }
  }
  const r = replayCheckers(m.moves as string[], m.rules ?? C.DEFAULT_RULES)
  return r && { over: r.over, winner: r.winner }
}

/** Both fleets, in player order – or null while someone is still placing theirs. */
export function shipsFleets(m: Match): [S.Ship[], S.Ship[]] | null {
  const a = m.fleets?.[m.players[0]], b = m.fleets?.[m.players[1]]
  return a && b ? [a, b] : null
}

/** Both secrets in player order (bulls: each one's own code; word: the word each one wrote) – or null while missing. */
export function secretsOf(m: Match): [string, string] | null {
  const a = m.secrets?.[m.players[0]], b = m.secrets?.[m.players[1]]
  return a && b ? [a, b] : null
}
/** 🔤 The word each player has to guess = the one the other player wrote. */
export const wordsToGuess = (s: [string, string]): [string, string] => [s[1], s[0]]

/** Does this player still have to hide their fleet / code / word? */
export function needsSetup(m: Match, memberId: string) {
  if (m.status !== 'playing' || !SETUP_GAMES.includes(m.game)) return false
  return m.game === 'ships' ? !m.fleets?.[memberId] : !m.secrets?.[memberId]
}

/** Whose turn it is (0 / 1), or null when nobody can move (placing fleets, or a reversi game that ended). */
export function turnOf(m: Match): 0 | 1 | null {
  if (m.game === 'ships' && !shipsFleets(m)) return null
  if ((m.game === 'bulls' || m.game === 'word') && !secretsOf(m)) return null
  if (m.game === 'memory') return M.replay(M.deal(m.level ?? 'medium', m.seed ?? m.id), m.moves as number[])?.turn ?? null
  if (m.game === 'backgammon') { const r = BG.replay(m.seed ?? m.id, m.moves as string[]); return r && !r.over ? r.turn : null }
  if (m.game === 'reversi') { const t = R.replay(m.moves as number[])?.turn; return t ? ((t - 1) as 0 | 1) : null }
  return (m.moves.length % 2) as 0 | 1
}
export const myIndex = (m: Match, memberId: string): 0 | 1 | -1 => (m.players[0] === memberId ? 0 : m.players[1] === memberId ? 1 : -1)

/** 🔁 The score of the whole series, including this game once it's over (wins by memberId). */
export function seriesScore(m: Match) {
  const t = m.tally ?? { wins: {}, draws: 0, rounds: 0 }
  if (m.status !== 'over') return { ...t, round: t.rounds + 1 }
  const won = m.winner === 0 || m.winner === 1 ? m.players[m.winner] : null
  return { wins: won ? { ...t.wins, [won]: (t.wins[won] ?? 0) + 1 } : t.wins, draws: t.draws + (won ? 0 : 1), rounds: t.rounds + 1, round: t.rounds + 1 }
}
/** The newest "play again" after this game, if anyone asked. */
export const rematchAfter = (all: Match[] | undefined, id: string) => [...(all ?? [])].reverse().find((x) => x.rematchOf === id)
/** Who made the last move (the one who already knows what it did). */
export const lastMover = (m: Match): 0 | 1 | null => (m.moves.length ? turnOf({ ...m, status: 'playing', moves: m.moves.slice(0, -1) }) : null)
