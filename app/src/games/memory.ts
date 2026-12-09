/** 🃏 Memory: pairs of picture cards, face down; turn two over – a pair stays open. */

export type Level = 'easy' | 'medium' | 'hard'
export const PAIRS: Record<Level, number> = { easy: 6, medium: 8, hard: 12 }
export const COLS: Record<Level, number> = { easy: 3, medium: 4, hard: 4 }

const SETS = [
  ['🐶', '🐱', '🦊', '🐼', '🐸', '🦁', '🐵', '🐰', '🐻', '🐨', '🐯', '🦄', '🐙', '🦋', '🐢', '🐧'],
  ['🍎', '🍌', '🍇', '🍓', '🍉', '🍍', '🥑', '🍒', '🍑', '🥥', '🍋', '🥕', '🌽', '🍩', '🍪', '🧁'],
  ['⚽', '🏀', '🎸', '🚀', '🎈', '🎨', '🚲', '🛹', '🎮', '🧩', '🪁', '🎯', '🏆', '⛵', '🚂', '🎪'],
]

export interface Card { id: number; face: string }

export function deal(level: Level): Card[] {
  const set = SETS[Math.floor(Math.random() * SETS.length)]
  const faces = [...set].sort(() => Math.random() - 0.5).slice(0, PAIRS[level])
  const cards = [...faces, ...faces].map((face, id) => ({ id, face }))
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]] }
  return cards
}
