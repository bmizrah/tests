/** 🃏 Memory: pairs of picture cards, face down; turn two over – a pair stays open (and you play again). */
import { rng, shuffle } from './rng'

export type Level = 'easy' | 'medium' | 'hard'
export const PAIRS: Record<Level, number> = { easy: 6, medium: 8, hard: 12 }
export const COLS: Record<Level, number> = { easy: 3, medium: 4, hard: 4 }

const SETS = [
  ['🐶', '🐱', '🦊', '🐼', '🐸', '🦁', '🐵', '🐰', '🐻', '🐨', '🐯', '🦄', '🐙', '🦋', '🐢', '🐧'],
  ['🍎', '🍌', '🍇', '🍓', '🍉', '🍍', '🥑', '🍒', '🍑', '🥥', '🍋', '🥕', '🌽', '🍩', '🍪', '🧁'],
  ['⚽', '🏀', '🎸', '🚀', '🎈', '🎨', '🚲', '🛹', '🎮', '🧩', '🪁', '🎯', '🏆', '⛵', '🚂', '🎪'],
]

export interface Card { id: number; face: string }

/** A shuffled deck – from a seed when two phones must see the same cards. */
export function deal(level: Level, seed?: string): Card[] {
  const rand = seed ? rng(seed) : Math.random
  const set = SETS[Math.floor(rand() * SETS.length)]
  const faces = shuffle(set, rand).slice(0, PAIRS[level])
  return shuffle([...faces, ...faces].map((face, id) => ({ id, face })), rand)
}

/**
 * A game between two phones, from the moves (each move = one card turned over).
 * Find a pair → same player again; miss → the other player. null if a move isn't legal.
 */
export function replay(cards: Card[], moves: number[]) {
  const found = new Map<number, 0 | 1>()
  let turn: 0 | 1 = 0
  let open: number | null = null
  let missed: [number, number] | null = null // the last two cards that didn't match
  for (const m of moves) {
    if (!Number.isInteger(m) || m < 0 || m >= cards.length || found.has(m) || m === open || found.size === cards.length) return null
    if (open === null) { open = m; missed = null; continue }
    if (cards[open].face === cards[m].face) { found.set(open, turn).set(m, turn); missed = null }
    else { missed = [open, m]; turn = turn === 0 ? 1 : 0 }
    open = null
  }
  const pairs: [number, number] = [0, 0]
  for (const p of found.values()) pairs[p] += 0.5
  const over = found.size === cards.length
  const winner: 0 | 1 | null = !over || pairs[0] === pairs[1] ? null : pairs[0] > pairs[1] ? 0 : 1
  return { found, turn, open, missed, pairs, over, winner }
}
